from datetime import datetime
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, Query, Request, status, UploadFile, File, Form
from sqlalchemy.orm import Session

from app.core.security import sign_upload_list
from app.dependencies.database import get_db
from app.dependencies.auth import (
    get_current_user_context,
    require_manager_or_admin_context,
    require_outbox_worker_or_admin,
)
from app.schemas.user_context import UserContext
from app.schemas.field_officer_tour import (
    PatrolQuestionItem,
    CreatePatrolQuestionRequest,
    UpdatePatrolQuestionRequest,
    CreateTourRequest,
    UpdateTourRequest,
    CreateCheckpointRequest,
    UpdateCheckpointRequest,
    CreateQuestionRequest,
    UpdateQuestionRequest,
    CreateTourAssignmentRequest,
    BulkCreateTourAssignmentRequest,
    UpdateTourAssignmentRequest,
    AssignTourToSitesRequest,
    ReorderRequest,
    StartTourVisitRequest,
    SubmitCheckpointVerificationRequest,
    SubmitQuestionResponseRequest,
    OfflineTourSyncBundle,
    CompleteTourVisitRequest,
    ClaimOutboxRequest,
    AcknowledgeNotificationRequest,
)
from app.services.field_officer_tour_service import FieldOfficerTourService

from app.models.site import Site

from app.models.client import Client

router = APIRouter(prefix="/tours", tags=["field-officer-tours"])


# =============================================================================
# TOUR TEMPLATES
# =============================================================================

@router.get("")
@router.get("/")
def get_tours(
    branch_oid: Optional[int] = Query(None, description="Optional Branch OID filter"),
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Retrieve tours filtered strictly by authorized branches."""
    tours = FieldOfficerTourService.get_tours(db=db, current_user=current_user, branch_oid=branch_oid)
    return [
        {
            "oid": t.oid,
            "branch_oid": t.branch_oid,
            "tour_code": t.tour_code,
            "tour_name": t.tour_name,
            "description": t.description,
            "estimated_duration_minutes": t.estimated_duration_minutes,
            "is_mandatory": t.is_mandatory,
            "allow_ad_hoc_execution": t.allow_ad_hoc_execution,
            "is_active": t.is_active,
            "created_at": t.created_at.isoformat() if t.created_at else None,
            "updated_at": t.updated_at.isoformat() if t.updated_at else None,
        }
        for t in tours
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
@router.post("/", status_code=status.HTTP_201_CREATED)
def create_tour(
    req: CreateTourRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Create a new tour template under the authorized branch."""
    tour = FieldOfficerTourService.create_tour(db=db, current_user=current_user, req=req)
    return {
        "oid": tour.oid,
        "branch_oid": tour.branch_oid,
        "tour_code": tour.tour_code,
        "tour_name": tour.tour_name,
        "description": tour.description,
        "estimated_duration_minutes": tour.estimated_duration_minutes,
        "is_mandatory": tour.is_mandatory,
        "allow_ad_hoc_execution": tour.allow_ad_hoc_execution,
        "is_active": tour.is_active,
        "created_at": tour.created_at.isoformat() if tour.created_at else None,
        "updated_at": tour.updated_at.isoformat() if tour.updated_at else None,
    }


# =============================================================================
# SITE & CUSTOM VISIT TOUR DISCOVERY (STATIC ROUTES BEFORE /{tour_oid})
# =============================================================================

@router.get("/assigned-to-site")
def get_available_tours_for_site(
    site_oid: int = Query(..., description="Target Site OID"),
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Fetch assigned tours and ad-hoc tours available for a registered site."""
    return FieldOfficerTourService.get_available_tours_for_site(
        db=db,
        current_user=current_user,
        site_oid=site_oid
    )


@router.get("/sites/{site_oid}/available")
def get_available_tours_for_site_by_path(
    site_oid: int,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Fetch assigned tours and ad-hoc tours available for a registered site by path parameter."""
    return FieldOfficerTourService.get_available_tours_for_site(
        db=db,
        current_user=current_user,
        site_oid=site_oid
    )


@router.get("/assigned-to-custom-visit")
def get_available_tours_for_custom_visit(
    custom_visit_oid: int = Query(..., description="Target Custom Visit OID"),
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Fetch ad-hoc tours available for a custom visit."""
    return FieldOfficerTourService.get_available_tours_for_custom_visit(
        db=db,
        current_user=current_user,
        custom_visit_oid=custom_visit_oid
    )


@router.get("/custom-visits/{custom_visit_oid}/available")
def get_available_tours_for_custom_visit_by_path(
    custom_visit_oid: int,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Fetch ad-hoc tours available for a custom visit by path parameter."""
    return FieldOfficerTourService.get_available_tours_for_custom_visit(
        db=db,
        current_user=current_user,
        custom_visit_oid=custom_visit_oid
    )


# =============================================================================
# CHECKPOINTS & QUESTIONS (LEVEL-1 PARENT TOUR LOCKED)
# =============================================================================

@router.post("/{tour_oid}/checkpoints", status_code=status.HTTP_201_CREATED)
def create_checkpoint(
    tour_oid: int,
    req: CreateCheckpointRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Create a checkpoint, acquiring Level-1 parent tour row lock first."""
    cp = FieldOfficerTourService.create_checkpoint(db=db, current_user=current_user, tour_oid=tour_oid, req=req)
    return {
        "oid": cp.oid,
        "tour_oid": cp.tour_oid,
        "checkpoint_name": cp.checkpoint_name,
        "description": cp.description,
        "sequence_order": cp.sequence_order,
        "is_mandatory": cp.is_mandatory,
        "verification_mode": cp.verification_mode,
        "target_latitude": cp.target_latitude,
        "target_longitude": cp.target_longitude,
        "geofence_radius_meters": cp.geofence_radius_meters,
        "qr_code_value": cp.qr_code_value,
        "qr_rotation_interval_seconds": cp.qr_rotation_interval_seconds,
        "is_active": cp.is_active,
    }


@router.put("/checkpoints/{checkpoint_oid}")
def update_checkpoint(
    checkpoint_oid: int,
    req: UpdateCheckpointRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Update a checkpoint, acquiring Level-1 parent tour row lock first."""
    cp = FieldOfficerTourService.update_checkpoint(db=db, current_user=current_user, checkpoint_oid=checkpoint_oid, req=req)
    return {
        "oid": cp.oid,
        "tour_oid": cp.tour_oid,
        "checkpoint_name": cp.checkpoint_name,
        "description": cp.description,
        "sequence_order": cp.sequence_order,
        "is_mandatory": cp.is_mandatory,
        "verification_mode": cp.verification_mode,
        "target_latitude": cp.target_latitude,
        "target_longitude": cp.target_longitude,
        "geofence_radius_meters": cp.geofence_radius_meters,
        "qr_code_value": cp.qr_code_value,
        "qr_rotation_interval_seconds": cp.qr_rotation_interval_seconds,
        "is_active": cp.is_active,
    }


@router.delete("/checkpoints/{checkpoint_oid}")
def delete_checkpoint(
    checkpoint_oid: int,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Soft-delete a checkpoint under Level-1 parent tour row lock."""
    return FieldOfficerTourService.delete_checkpoint(db=db, current_user=current_user, checkpoint_oid=checkpoint_oid)


@router.post("/checkpoints/{checkpoint_oid}/questions", status_code=status.HTTP_201_CREATED)
def create_question(
    checkpoint_oid: int,
    req: CreateQuestionRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Create a question, acquiring Level-1 parent tour row lock first."""
    q = FieldOfficerTourService.create_question(db=db, current_user=current_user, checkpoint_oid=checkpoint_oid, req=req)
    return {
        "oid": q.oid,
        "checkpoint_oid": q.checkpoint_oid,
        "question_text": q.question_text,
        "sequence_order": q.sequence_order,
        "response_type": q.response_type,
        "options_json": q.options_json,
        "is_mandatory": q.is_mandatory,
        "is_critical": q.is_critical,
        "failure_values_json": q.failure_values_json,
        "photo_required": q.photo_required,
        "min_photos": q.min_photos,
        "max_photos": q.max_photos,
        "comment_required_on_failure": q.comment_required_on_failure,
        "is_active": q.is_active,
    }


@router.put("/questions/{question_oid}")
def update_question(
    question_oid: int,
    req: UpdateQuestionRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Update a question, acquiring Level-1 parent tour row lock first."""
    q = FieldOfficerTourService.update_question(db=db, current_user=current_user, question_oid=question_oid, req=req)
    return {
        "oid": q.oid,
        "checkpoint_oid": q.checkpoint_oid,
        "question_text": q.question_text,
        "sequence_order": q.sequence_order,
        "response_type": q.response_type,
        "options_json": q.options_json,
        "is_mandatory": q.is_mandatory,
        "is_critical": q.is_critical,
        "failure_values_json": q.failure_values_json,
        "photo_required": q.photo_required,
        "min_photos": q.min_photos,
        "max_photos": q.max_photos,
        "comment_required_on_failure": q.comment_required_on_failure,
        "is_active": q.is_active,
    }


@router.delete("/questions/{question_oid}")
def delete_question(
    question_oid: int,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Soft-delete a question under Level-1 parent tour row lock."""
    return FieldOfficerTourService.delete_question(db=db, current_user=current_user, question_oid=question_oid)


# =============================================================================
# TOUR ASSIGNMENTS
# =============================================================================

@router.get("/assignments")
def get_assignments(
    branch_oid: Optional[int] = Query(None, description="Optional Branch filter"),
    site_oid: Optional[int] = Query(None, description="Optional Site filter"),
    tour_oid: Optional[int] = Query(None, description="Optional Tour filter"),
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Retrieve assignments filtered strictly by authorized branches."""
    assignments = FieldOfficerTourService.get_assignments(
        db=db,
        current_user=current_user,
        branch_oid=branch_oid,
        site_oid=site_oid,
        tour_oid=tour_oid
    )
    site_ids = [a.site_oid for a in assignments if a.site_oid]
    client_name_map = {}
    if site_ids:
        rows = db.query(Site.oid, Client.name).join(Client, Site.CLIENTT == Client.oid).filter(Site.oid.in_(site_ids)).all()
        client_name_map = {r[0]: r[1] for r in rows}
    return [
        {
            "oid": a.oid,
            "site_oid": a.site_oid,
            "site_name": a.site.name if a.site else None,
            "client_name": client_name_map.get(a.site_oid),
            "tour_oid": a.tour_oid,
            "tour_name": a.tour.tour_name if a.tour else None,
            "branch_oid": a.branch_oid,
            "tour_sequence": a.tour_sequence,
            "assignment_frequency": a.assignment_frequency,
            "status": a.status,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in assignments
    ]


@router.get("/assignments/{assignment_oid}")
def get_assignment_by_oid(
    assignment_oid: int,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Retrieve an assignment by OID with branch authorization check."""
    a = FieldOfficerTourService.get_assignment_by_oid(db=db, current_user=current_user, assignment_oid=assignment_oid)
    return {
        "oid": a.oid,
        "site_oid": a.site_oid,
        "site_name": a.site.name if a.site else None,
        "tour_oid": a.tour_oid,
        "tour_name": a.tour.tour_name if a.tour else None,
        "branch_oid": a.branch_oid,
        "tour_sequence": a.tour_sequence,
        "assignment_frequency": a.assignment_frequency,
        "status": a.status,
        "created_at": a.created_at.isoformat() if a.created_at else None,
    }


@router.post("/assignments", status_code=status.HTTP_201_CREATED)
def create_tour_assignment(
    req: CreateTourAssignmentRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Assign a tour to a site with strict cross-branch validation."""
    assignment = FieldOfficerTourService.create_tour_assignment(db=db, current_user=current_user, req=req)
    return {
        "oid": assignment.oid,
        "site_oid": assignment.site_oid,
        "site_name": assignment.site.name if assignment.site else None,
        "tour_oid": assignment.tour_oid,
        "tour_name": assignment.tour.tour_name if assignment.tour else None,
        "branch_oid": assignment.branch_oid,
        "tour_sequence": assignment.tour_sequence,
        "assignment_frequency": assignment.assignment_frequency,
        "status": assignment.status,
        "created_at": assignment.created_at.isoformat() if assignment.created_at else None,
    }


@router.post("/assignments/bulk", status_code=status.HTTP_201_CREATED)
def bulk_create_tour_assignments(
    req: BulkCreateTourAssignmentRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Bulk assign tours to sites atomically."""
    assignments = FieldOfficerTourService.bulk_create_tour_assignments(db=db, current_user=current_user, req=req)
    site_ids = [a.site_oid for a in assignments if a.site_oid]
    client_name_map = {}
    if site_ids:
        rows = db.query(Site.oid, Client.name).join(Client, Site.CLIENTT == Client.oid).filter(Site.oid.in_(site_ids)).all()
        client_name_map = {r[0]: r[1] for r in rows}
    return [
        {
            "oid": a.oid,
            "site_oid": a.site_oid,
            "site_name": a.site.name if a.site else None,
            "client_name": client_name_map.get(a.site_oid),
            "tour_oid": a.tour_oid,
            "tour_name": a.tour.tour_name if a.tour else None,
            "branch_oid": a.branch_oid,
            "status": a.status,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in assignments
    ]


@router.put("/assignments/{assignment_oid}")
def update_tour_assignment(
    assignment_oid: int,
    req: UpdateTourAssignmentRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Update an assignment with strict authorization and cross-branch prevention."""
    a = FieldOfficerTourService.update_tour_assignment(db=db, current_user=current_user, assignment_oid=assignment_oid, req=req)
    return {
        "oid": a.oid,
        "site_oid": a.site_oid,
        "site_name": a.site.name if a.site else None,
        "tour_oid": a.tour_oid,
        "tour_name": a.tour.tour_name if a.tour else None,
        "branch_oid": a.branch_oid,
        "tour_sequence": a.tour_sequence,
        "assignment_frequency": a.assignment_frequency,
        "status": a.status,
        "created_at": a.created_at.isoformat() if a.created_at else None,
    }


@router.delete("/assignments/{assignment_oid}")
def delete_tour_assignment(
    assignment_oid: int,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Soft-delete an assignment with branch authorization verification."""
    return FieldOfficerTourService.delete_tour_assignment(db=db, current_user=current_user, assignment_oid=assignment_oid)


# =============================================================================
# TOUR VISITS & EXECUTION (ALIASES FOR BOTH /executions/ AND /visits/)
# =============================================================================

@router.post("/executions/start", status_code=status.HTTP_201_CREATED)
@router.post("/visits/start", status_code=status.HTTP_201_CREATED)
def start_tour_visit(
    req: StartTourVisitRequest,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Start a tour visit, sealing an immutable snapshot under row lock."""
    officer_oid = FieldOfficerTourService.resolve_authenticated_officer_oid(db, current_user)
    visit = FieldOfficerTourService.start_tour_visit(
        db=db,
        current_user=current_user,
        officer_oid=officer_oid,
        req=req
    )
    return {
        "oid": visit.oid,
        "visit_uid": visit.visit_uid,
        "tour_oid": visit.tour_oid,
        "branch_oid": visit.branch_oid,
        "status": visit.status,
        "total_checkpoints_count": visit.total_checkpoints_count,
        "tour_snapshot": visit.tour_snapshot_json,
    }


@router.post("/executions/{tour_visit_oid}/checkpoints/verify")
@router.post("/visits/{tour_visit_oid}/checkpoints/verify")
def verify_checkpoint(
    tour_visit_oid: int,
    req: SubmitCheckpointVerificationRequest,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Record a checkpoint verification attempt against the immutable snapshot."""
    cp_visit = FieldOfficerTourService.verify_checkpoint(
        db=db,
        tour_visit_oid=tour_visit_oid,
        req=req,
        current_user=current_user
    )
    oid_val = getattr(cp_visit, "oid", None) if not isinstance(cp_visit, dict) else cp_visit.get("oid", cp_visit.get("checkpoint_visit_oid"))
    cp_oid_val = getattr(cp_visit, "checkpoint_oid", None) if not isinstance(cp_visit, dict) else cp_visit.get("checkpoint_oid")
    status_val = getattr(cp_visit, "verification_status", None) if not isinstance(cp_visit, dict) else cp_visit.get("verification_status")
    attempt_val = getattr(cp_visit, "attempt_count", None) if not isinstance(cp_visit, dict) else cp_visit.get("attempt_count")
    reason_val = getattr(cp_visit, "failure_reason", None) if not isinstance(cp_visit, dict) else cp_visit.get("failure_reason")
    dist_val = getattr(cp_visit, "calculated_distance_meters", None) if not isinstance(cp_visit, dict) else cp_visit.get("calculated_distance_meters")

    return {
        "oid": oid_val,
        "checkpoint_oid": cp_oid_val,
        "verification_status": status_val,
        "attempt_count": attempt_val,
        "failure_reason": reason_val,
        "calculated_distance_meters": dist_val,
    }


@router.post("/executions/{tour_visit_oid}/checkpoints/{checkpoint_oid}/verify")
@router.post("/visits/{tour_visit_oid}/checkpoints/{checkpoint_oid}/verify")
def verify_checkpoint_nested(
    tour_visit_oid: int,
    checkpoint_oid: int,
    req: SubmitCheckpointVerificationRequest,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Record a checkpoint verification attempt by path checkpoint OID."""
    req.checkpoint_oid = checkpoint_oid
    return verify_checkpoint(tour_visit_oid=tour_visit_oid, req=req, current_user=current_user, db=db)


@router.post("/executions/{tour_visit_oid}/responses")
@router.post("/visits/{tour_visit_oid}/responses")
def submit_question_response(
    tour_visit_oid: int,
    req: SubmitQuestionResponseRequest,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Submit a single question response with full two-factor snapshot validation."""
    resp = FieldOfficerTourService.submit_question_response(
        db=db,
        tour_visit_oid=tour_visit_oid,
        req=req,
        current_user=current_user
    )
    return {
        "oid": resp.oid,
        "checkpoint_oid": resp.checkpoint_oid,
        "question_oid": resp.question_oid,
        "is_failed": resp.is_failed,
        "server_revision": resp.server_revision,
        "submitted_at": resp.submitted_at.isoformat(),
    }


@router.post("/executions/{tour_visit_oid}/questions/{question_oid}/respond")
@router.post("/visits/{tour_visit_oid}/questions/{question_oid}/respond")
def submit_question_response_nested(
    tour_visit_oid: int,
    question_oid: int,
    req: SubmitQuestionResponseRequest,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Submit a single question response by path question OID."""
    req.question_oid = question_oid
    return submit_question_response(tour_visit_oid=tour_visit_oid, req=req, current_user=current_user, db=db)


@router.post("/executions/{tour_visit_oid}/responses/bulk")
@router.post("/visits/{tour_visit_oid}/responses/bulk")
def submit_bulk_responses(
    tour_visit_oid: int,
    responses: List[SubmitQuestionResponseRequest],
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Submit a batch of question responses atomically."""
    results = FieldOfficerTourService.submit_bulk_responses(
        db=db,
        tour_visit_oid=tour_visit_oid,
        responses=responses,
        current_user=current_user
    )
    return [
        {
            "oid": r.oid,
            "checkpoint_oid": r.checkpoint_oid,
            "question_oid": r.question_oid,
            "is_failed": r.is_failed,
            "server_revision": r.server_revision,
        }
        for r in results
    ]


@router.post("/evidence/upload", status_code=status.HTTP_201_CREATED)
async def upload_tour_evidence(
    tour_visit_oid: int = Form(..., description="Target execution visit OID"),
    checkpoint_oid: int = Form(..., description="Target checkpoint OID"),
    question_oid: int = Form(..., description="Target question OID"),
    file: UploadFile = File(..., description="Image file (JPEG, PNG, WebP)"),
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Upload photo evidence for a question, validating visit snapshot, officer ownership, magic bytes, and persisting safely."""
    import os
    import uuid
    from pathlib import Path
    from fastapi import HTTPException
    from app.config.settings import settings
    from app.repositories.field_officer_tour_repository import FieldOfficerTourRepository

    visit = FieldOfficerTourRepository.get_visit_by_oid(db, tour_visit_oid)
    if not visit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Visit {tour_visit_oid} not found.")

    FieldOfficerTourService.validate_user_branch_access(current_user, visit.branch_oid)

    # Validate officer ownership: if not admin/manager, must match the visit's assigned officer
    officer_oid = FieldOfficerTourService.resolve_authenticated_officer_oid(db, current_user)
    is_mgmt = current_user.is_admin() or str(current_user.app_role).lower() in ["area_manager", "qrda_areamanager", "manager"]
    if not is_mgmt and visit.officer_oid != officer_oid:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied: Tour visit {tour_visit_oid} belongs to officer {visit.officer_oid}, not authenticated officer {officer_oid}."
        )

    FieldOfficerTourService.validate_question_against_snapshot(visit, checkpoint_oid, question_oid)

    allowed_types = ["image/jpeg", "image/png", "image/webp"]
    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid file type '{file.content_type}'. Allowed MIME types: {allowed_types}"
        )

    content = await file.read()
    max_size = 10 * 1024 * 1024  # 10 MB
    if len(content) == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded file is empty."
        )
    if len(content) > max_size:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File size exceeds maximum limit of 10MB (got {len(content)} bytes)."
        )

    # Validate actual file magic bytes rather than trusting client MIME header alone
    is_jpeg = content.startswith(b"\xff\xd8\xff")
    is_png = content.startswith(b"\x89PNG\r\n\x1a\n")
    is_webp = len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"

    magic_checks = {
        "image/jpeg": (is_jpeg, ".jpg"),
        "image/png": (is_png, ".png"),
        "image/webp": (is_webp, ".webp"),
    }
    valid_magic, ext = magic_checks[file.content_type]
    if not valid_magic:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="File binary signature does not match declared image MIME type.",
        )

    # Anti-traversal & collision protection: discard client path, sanitize basename, use random UUID
    clean_client_filename = os.path.basename(file.filename) if file.filename else f"photo{ext}"
    evidence_id = f"evi_{uuid.uuid4().hex[:12]}"
    safe_visit_id = int(tour_visit_oid)
    safe_cp_id = int(checkpoint_oid)
    safe_q_id = int(question_oid)
    filename = f"evidence_{safe_visit_id}_{safe_cp_id}_{safe_q_id}_{uuid.uuid4().hex[:8]}{ext}"

    upload_root = Path(settings.UPLOAD_DIR).resolve()
    visit_dir = (upload_root / "tours" / str(safe_visit_id)).resolve()
    target_path = (visit_dir / filename).resolve()
    if not target_path.is_relative_to(upload_root):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid target upload path.")

    visit_dir.mkdir(parents=True, exist_ok=True)
    with open(target_path, "wb") as out_f:
        out_f.write(content)

    file_path = f"/uploads/tours/{safe_visit_id}/{filename}"

    return {
        "evidence_id": evidence_id,
        "file_path": file_path,
        "file_name": clean_client_filename,
        "mime_type": file.content_type,
        "file_size": len(content),
        "uploaded_at": datetime.utcnow().isoformat(),
    }


@router.post("/executions/sync-offline-bundle")
@router.post("/executions/sync-offline")
@router.post("/visits/sync-offline-bundle")
@router.post("/visits/sync-offline")
def sync_offline_tour_bundle(
    bundle: OfflineTourSyncBundle,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Synchronize an offline tour execution bundle atomically with full snapshot verification."""
    return FieldOfficerTourService.sync_offline_tour_bundle(
        db=db,
        bundle=bundle,
        current_user=current_user
    )


# =============================================================================
# REORDERING (PARENT TOUR LOCKED)
# =============================================================================

@router.post("/{tour_oid}/checkpoints/reorder")
def reorder_checkpoints(
    tour_oid: int,
    req: ReorderRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Reorder checkpoints within a tour under parent tour Level-1 lock."""
    return FieldOfficerTourService.reorder_checkpoints(
        db=db,
        current_user=current_user,
        tour_oid=tour_oid,
        req=req
    )


@router.post("/checkpoints/{checkpoint_oid}/questions/reorder")
def reorder_questions(
    checkpoint_oid: int,
    req: ReorderRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Reorder questions within a checkpoint under parent tour Level-1 lock."""
    return FieldOfficerTourService.reorder_questions(
        db=db,
        current_user=current_user,
        checkpoint_oid=checkpoint_oid,
        req=req
    )


# =============================================================================
# ASSIGNMENTS & DISCOVERY
# =============================================================================

@router.post("/assignments/assign-to-sites", status_code=status.HTTP_201_CREATED)
def assign_tour_to_multiple_sites(
    req: AssignTourToSitesRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Assign a single tour to multiple sites belonging to the same branch."""
    assignments = FieldOfficerTourService.assign_tour_to_multiple_sites(
        db=db,
        current_user=current_user,
        req=req
    )
    result = []
    for a in assignments:
        if isinstance(a, dict):
            result.append(a)
        else:
            result.append({
                "oid": a.oid,
                "site_oid": a.site_oid,
                "site_name": a.site.name if hasattr(a, "site") and a.site else None,
                "tour_oid": a.tour_oid,
                "tour_name": a.tour.tour_name if hasattr(a, "tour") and a.tour else None,
                "branch_oid": a.branch_oid,
                "tour_sequence": a.tour_sequence,
                "assignment_frequency": a.assignment_frequency,
                "status": a.status,
                "created_at": a.created_at.isoformat() if hasattr(a, "created_at") and a.created_at else None,
            })
    return result


@router.get("/{tour_oid}/snapshot")
@router.get("/{tour_oid}/blueprint")
def get_tour_blueprint(
    tour_oid: int,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Fetch authoritative blueprint (checkpoints + questions) for execution."""
    return FieldOfficerTourService.get_tour_blueprint(
        db=db,
        current_user=current_user,
        tour_oid=tour_oid
    )


# =============================================================================
# VISIT COMPLETION
# =============================================================================

@router.post("/executions/{tour_visit_oid}/complete")
@router.post("/visits/{tour_visit_oid}/complete")
def complete_tour_visit(
    tour_visit_oid: int,
    req: CompleteTourVisitRequest,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Complete a tour visit, enforcing mandatory checkpoints/questions and enqueuing alerts."""
    res = FieldOfficerTourService.complete_tour_visit(
        db=db,
        current_user=current_user,
        tour_visit_oid=tour_visit_oid,
        req=req
    )
    if isinstance(res, dict):
        return res
    return {
        "status": getattr(res, "status", "COMPLETED"),
        "visit_uid": getattr(res, "visit_uid", ""),
        "tour_visit_oid": getattr(res, "oid", tour_visit_oid),
        "completed_at": res.completed_at.isoformat() if getattr(res, "completed_at", None) else None,
        "total_checkpoints_count": getattr(res, "total_checkpoints_count", 0),
        "verified_checkpoints_count": getattr(res, "verified_checkpoints_count", 0),
        "failed_responses_count": getattr(res, "failed_responses_count", 0),
        "critical_failures_count": getattr(res, "critical_failures_count", 0),
        "summary_notes": getattr(res, "summary_notes", None),
        "summary_metrics": {
            "critical_failures_count": getattr(res, "critical_failures_count", 0),
            "failed_responses_count": getattr(res, "failed_responses_count", 0),
            "verified_checkpoints_count": getattr(res, "verified_checkpoints_count", 0),
            "total_checkpoints_count": getattr(res, "total_checkpoints_count", 0),
        }
    }


# =============================================================================
# EXECUTION REPORTS & HISTORY
# =============================================================================

@router.get("/executions")
@router.get("/reports/executions")
def list_execution_reports(
    branch_oid: Optional[int] = Query(None, description="Branch OID filter"),
    site_oid: Optional[int] = Query(None, description="Site OID filter"),
    officer_oid: Optional[int] = Query(None, description="Officer OID filter"),
    status: Optional[str] = Query(None, description="Status filter (IN_PROGRESS, COMPLETED, ABANDONED)"),
    from_date: Optional[datetime] = Query(None, description="From start date"),
    to_date: Optional[datetime] = Query(None, description="To start date"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Retrieve execution reports for Area Managers scoped to authorized branches."""
    return FieldOfficerTourService.list_execution_reports(
        db=db,
        current_user=current_user,
        branch_oid=branch_oid,
        site_oid=site_oid,
        officer_oid=officer_oid,
        status_filter=status,
        from_date=from_date,
        to_date=to_date,
        limit=limit,
        offset=offset
    )


@router.get("/executions/{tour_visit_oid}")
@router.get("/reports/executions/{tour_visit_oid}")
def get_execution_report_details(
    tour_visit_oid: int,
    request: Request,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Retrieve full execution report details (snapshot, checkpoints, responses, evidence)."""
    details = FieldOfficerTourService.get_execution_report_details(
        db=db,
        current_user=current_user,
        tour_visit_oid=tour_visit_oid
    )
    if "/reports/" in request.url.path and isinstance(details, dict):
        for resp in details.get("responses", []):
            if isinstance(resp, dict) and resp.get("photos"):
                resp["photos"] = sign_upload_list(resp["photos"], current_user)
    return details


# =============================================================================
# NOTIFICATION OUTBOX & INBOX
# =============================================================================

@router.post("/outbox/claim")
@router.post("/notifications/outbox/claim")
def claim_outbox_notifications(
    req: ClaimOutboxRequest,
    _worker: str = Depends(require_outbox_worker_or_admin),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Worker claims pending/expired outbox alerts with unique fencing token."""
    return FieldOfficerTourService.claim_outbox_notifications(
        db=db,
        req=req
    )


@router.post("/outbox/{outbox_oid}/ack")
@router.post("/notifications/outbox/{outbox_oid}/ack")
def acknowledge_notification(
    outbox_oid: int,
    req: AcknowledgeNotificationRequest,
    _worker: str = Depends(require_outbox_worker_or_admin),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Acknowledge worker processing, enforcing lease and fencing token."""
    return FieldOfficerTourService.acknowledge_notification(
        db=db,
        outbox_oid=outbox_oid,
        req=req
    )


@router.get("/inbox")
@router.get("/notifications/inbox")
def get_user_inbox(
    limit: int = Query(50, ge=1, le=100),
    unread_only: bool = Query(False, description="Filter for unread alerts only"),
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Retrieve in-app dashboard alerts for the current Area Manager."""
    return FieldOfficerTourService.get_user_inbox(
        db=db,
        current_user=current_user,
        limit=limit,
        unread_only=unread_only
    )


@router.post("/inbox/{outbox_oid}/read")
@router.put("/inbox/{outbox_oid}/read")
@router.post("/notifications/inbox/{outbox_oid}/read")
@router.put("/notifications/inbox/{outbox_oid}/read")
def mark_notification_as_read(
    outbox_oid: int,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Mark a dashboard alert as read."""
    return FieldOfficerTourService.mark_notification_as_read(
        db=db,
        current_user=current_user,
        outbox_oid=outbox_oid
    )


# =============================================================================
# TOUR TEMPLATE BY OID (PARAMETRIC FALLBACK ROUTES)
# =============================================================================

@router.get("/{tour_oid}")
def get_tour_details(
    tour_oid: int,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Retrieve complete tour details with checkpoints and questions under branch authorization."""
    return FieldOfficerTourService.get_tour_details(db=db, current_user=current_user, tour_oid=tour_oid)


@router.put("/{tour_oid}")
def update_tour(
    tour_oid: int,
    req: UpdateTourRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Update a tour template under exclusive Level-1 parent row lock."""
    tour = FieldOfficerTourService.update_tour(db=db, current_user=current_user, tour_oid=tour_oid, req=req)
    return {
        "oid": tour.oid,
        "branch_oid": tour.branch_oid,
        "tour_code": tour.tour_code,
        "tour_name": tour.tour_name,
        "description": tour.description,
        "estimated_duration_minutes": tour.estimated_duration_minutes,
        "is_mandatory": tour.is_mandatory,
        "allow_ad_hoc_execution": tour.allow_ad_hoc_execution,
        "is_active": tour.is_active,
        "created_at": tour.created_at.isoformat() if tour.created_at else None,
        "updated_at": tour.updated_at.isoformat() if tour.updated_at else None,
    }


@router.delete("/{tour_oid}")
def delete_tour(
    tour_oid: int,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Soft delete a tour template."""
    return FieldOfficerTourService.delete_tour(db=db, current_user=current_user, tour_oid=tour_oid)


@router.post("/{tour_oid}/activate")
def activate_tour(
    tour_oid: int,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Activate a tour template."""
    tour = FieldOfficerTourService.set_tour_active_status(db=db, current_user=current_user, tour_oid=tour_oid, is_active=True)
    return {"oid": tour.oid, "is_active": tour.is_active}


@router.post("/{tour_oid}/deactivate")
def deactivate_tour(
    tour_oid: int,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Deactivate a tour template."""
    tour = FieldOfficerTourService.set_tour_active_status(db=db, current_user=current_user, tour_oid=tour_oid, is_active=False)
    return {"oid": tour.oid, "is_active": tour.is_active}

# =============================================================================
# PATROL QUESTION BANK (MASTER QUESTIONS LIBRARY)
# =============================================================================

@router.get("/checkpoints/library")
def get_checkpoints_library(
    branch_oid: Optional[int] = Query(None, description="Optional branch filter"),
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db)
) -> List[Dict[str, Any]]:
    """Retrieve all existing registered checkpoints across tours with associated questions."""
    return FieldOfficerTourService.get_checkpoints_library(
        db=db,
        current_user=current_user,
        branch_oid=branch_oid
    )


@router.get("/questions/library", response_model=List[PatrolQuestionItem])
@router.get("/question-bank", response_model=List[PatrolQuestionItem])
def get_patrol_questions_library(
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db)
) -> List[PatrolQuestionItem]:
    """Retrieve master patrol questions from PATROL_QUESTIONS with real usage metrics."""
    return FieldOfficerTourService.get_patrol_questions(db=db, current_user=current_user)


@router.post("/questions/library", response_model=PatrolQuestionItem, status_code=status.HTTP_201_CREATED)
@router.post("/question-bank", response_model=PatrolQuestionItem, status_code=status.HTTP_201_CREATED)
def create_patrol_question(
    req: CreatePatrolQuestionRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db)
) -> PatrolQuestionItem:
    """Create a new master question in PATROL_QUESTIONS."""
    return FieldOfficerTourService.create_patrol_question(db=db, current_user=current_user, req=req)


@router.put("/questions/library/{question_oid}", response_model=PatrolQuestionItem)
@router.put("/question-bank/{question_oid}", response_model=PatrolQuestionItem)
def update_patrol_question(
    question_oid: int,
    req: UpdatePatrolQuestionRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db)
) -> PatrolQuestionItem:
    """Update a master question in PATROL_QUESTIONS."""
    return FieldOfficerTourService.update_patrol_question(db=db, current_user=current_user, question_oid=question_oid, req=req)


@router.delete("/questions/library/{question_oid}")
@router.delete("/question-bank/{question_oid}")
def delete_patrol_question(
    question_oid: int,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Delete a master question from PATROL_QUESTIONS."""
    return FieldOfficerTourService.delete_patrol_question(db=db, current_user=current_user, question_oid=question_oid)

