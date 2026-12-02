import logging
logger = logging.getLogger(__name__)
from datetime import datetime
import uuid
import math
from typing import List, Optional, Dict, Any
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_, func, text

from app.models.site import Site
from app.models.employee import Employee
from app.models.branch import Branch
from app.models.new_client_visit import FieldOfficerNewClientVisits
from app.models.field_officer_visit import SiteVisitSession
from app.models.field_officer_tour import (
    FieldOfficerTour,
    FieldOfficerTourCheckpoint,
    FieldOfficerTourQuestion,
    FieldOfficerTourAssignment,
    FieldOfficerTourVisit,
    FieldOfficerTourCheckpointVisit,
    FieldOfficerTourResponse,
    FieldOfficerNotificationOutbox,
)
from app.repositories.field_officer_tour_repository import FieldOfficerTourRepository
from app.core.security import ensure_manager_or_admin
from app.schemas.user_context import UserContext
from app.schemas.field_officer_tour import (
    TourSnapshot,
    CheckpointSnapshot,
    QuestionSnapshot,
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


class FieldOfficerTourService:
    """
    Core service engine for Field Officer Tour Management.
    Enforces snapshot immutability, relational boundaries, cross-branch isolation,
    strict authorization, and concurrency locking across online and offline flows.
    """

    # =========================================================================
    # 1. AUTHORIZATION & CROSS-BRANCH VALIDATION
    # =========================================================================

    @staticmethod
    def validate_user_branch_access(current_user: UserContext, branch_oid: int) -> None:
        """
        Independently verify Area Manager branch authorization.
        Client-supplied branch IDs cannot bypass configured permissions.
        Automatically considers all Pune branches unified.
        """
        if current_user.is_admin():
            return
        from app.utils.branch_scoping import PUNE_BRANCH_OIDS
        authorized = current_user.get_authorized_branch_oids() or []
        if branch_oid in authorized:
            return
        if branch_oid in PUNE_BRANCH_OIDS and any(p in authorized for p in PUNE_BRANCH_OIDS):
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied: User {current_user.user_id} is not authorized for Branch OID {branch_oid}."
        )

    @staticmethod
    def validate_manager_branch_access(
        current_user: UserContext,
        branch_oid: int,
        action: str = "modify tour configuration",
    ) -> None:
        """Require Manager or Admin role AND authorized branch access."""
        ensure_manager_or_admin(current_user, action=action)
        FieldOfficerTourService.validate_user_branch_access(current_user, branch_oid)

    VALID_FREQUENCIES = {"EVERY_VISIT", "DAILY", "WEEKLY", "FORTNIGHTLY", "MONTHLY", "ON_DEMAND"}

    @staticmethod
    def validate_site_tour_branch_alignment(site: Site, tour: FieldOfficerTour, target_branch_oid: int) -> None:
        """
        Verify that Tour branch relations are valid (Pune branches 3, 6, 18 are unified).
        """
        from app.utils.branch_scoping import PUNE_BRANCH_OIDS
        pune_aligned = (tour.branch_oid in PUNE_BRANCH_OIDS and target_branch_oid in PUNE_BRANCH_OIDS)
        if tour.branch_oid != target_branch_oid and not pune_aligned:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Tour {tour.oid} belongs to Branch {tour.branch_oid}, but operation targeted Branch {target_branch_oid}."
            )

    @staticmethod
    def assign_tour_to_site_internal(
        db: Session,
        current_user: UserContext,
        tour: FieldOfficerTour,
        site_oid: int,
        assignment_frequency: str = "EVERY_VISIT",
        tour_sequence: Optional[int] = None
    ) -> FieldOfficerTourAssignment:
        from sqlalchemy import func
        site = db.query(Site).filter(Site.oid == site_oid).first()
        if not site:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Site {site_oid} not found.")

        # Sanitize frequency
        freq = (assignment_frequency or "EVERY_VISIT").upper()
        if freq not in FieldOfficerTourService.VALID_FREQUENCIES:
            freq = "EVERY_VISIT"

        # Calculate safe sequence for this site
        max_seq = db.query(func.max(FieldOfficerTourAssignment.tour_sequence)).filter(
            FieldOfficerTourAssignment.site_oid == site_oid,
            FieldOfficerTourAssignment.status == "ACTIVE",
            FieldOfficerTourAssignment.tour_oid != tour.oid,
            FieldOfficerTourAssignment.deleted_at.is_(None)
        ).scalar() or 0

        occupied = False
        if tour_sequence is not None:
            occupied = db.query(FieldOfficerTourAssignment.oid).filter(
                FieldOfficerTourAssignment.site_oid == site_oid,
                FieldOfficerTourAssignment.status == "ACTIVE",
                FieldOfficerTourAssignment.tour_sequence == tour_sequence,
                FieldOfficerTourAssignment.tour_oid != tour.oid,
                FieldOfficerTourAssignment.deleted_at.is_(None)
            ).first() is not None

        seq = (max_seq + 1) if (tour_sequence is None or occupied) else tour_sequence

        # Check existing assignment for this tour and site
        existing = db.query(FieldOfficerTourAssignment).filter(
            FieldOfficerTourAssignment.tour_oid == tour.oid,
            FieldOfficerTourAssignment.site_oid == site_oid,
            FieldOfficerTourAssignment.deleted_at.is_(None)
        ).first()

        if existing:
            existing.status = "ACTIVE"
            existing.assignment_frequency = freq
            existing.tour_sequence = seq
            other_asgns = db.query(FieldOfficerTourAssignment).filter(
                FieldOfficerTourAssignment.tour_oid == tour.oid,
                FieldOfficerTourAssignment.site_oid != site_oid,
                FieldOfficerTourAssignment.deleted_at.is_(None)
            ).all()
            for oa in other_asgns:
                oa.status = "INACTIVE"
            return existing

        # Deactivate previous site assignments for this tour to maintain 1-site association
        other_asgns = db.query(FieldOfficerTourAssignment).filter(
            FieldOfficerTourAssignment.tour_oid == tour.oid,
            FieldOfficerTourAssignment.deleted_at.is_(None)
        ).all()
        for oa in other_asgns:
            oa.status = "INACTIVE"

        creator_emp_oid = FieldOfficerTourService.resolve_creator_employee_oid(db, current_user, tour.branch_oid)

        asgn = FieldOfficerTourAssignment(
            site_oid=site_oid,
            tour_oid=tour.oid,
            branch_oid=tour.branch_oid,
            tour_sequence=seq,
            assignment_frequency=freq,
            status="ACTIVE",
            created_by_employee_oid=creator_emp_oid
        )
        db.add(asgn)
        return asgn

    # =========================================================================
    # 2. TOUR TEMPLATE LIFECYCLE & CONCURRENCY LOCKING
    # =========================================================================
    # Deadlock-free locking order:
    # Always acquire Level-1 lock on FIELD_OFFICER_TOURS (tour_oid) FOR UPDATE
    # before modifying or reading template checkpoints or questions.

    @staticmethod
    def derive_site_tour_prefix(site_name: str = "", tour_name: str = "") -> str:
        """
        Derive site tour prefix following organizational naming convention.
        E.g., Kasarwadi -> KT
        """
        import re
        s = (site_name or "").strip()
        t = (tour_name or "").strip()
        combined = f"{s} {t}".upper()

        if "KASARWADI" in combined:
            return "KT"

        client_prefixes = {"UDF", "TCL", "WIPRO", "INFY", "INFOSYS", "TCS", "ACCENTURE", "IBM", "GOOGLE", "AMAZON"}
        city_suffixes = {"PUNE", "MUMBAI", "DELHI", "BANGALORE", "BENGALURU", "HYDERABAD", "CHENNAI", "KOLKATA"}

        words = [w for w in re.split(r"[\s\-_/]+", s) if w]
        while words and words[0].upper() in client_prefixes:
            words.pop(0)
        while words and words[-1].upper() in city_suffixes:
            words.pop()

        if words:
            if len(words) == 1:
                return f"{words[0][0].upper()}T"
            else:
                initials = "".join(w[0].upper() for w in words[:2])
                return f"{initials}T" if len(initials) == 1 else initials

        tw = [w for w in re.split(r"[\s\-_/]+", t) if w]
        if tw:
            initials = "".join(w[0].upper() for w in tw[:2])
            return f"{initials}T" if len(initials) == 1 else initials
        return "TR"

    @staticmethod
    def generate_site_tour_code(
        db: Session,
        site_oid: Optional[int],
        tour_name: str,
        branch_oid: int
    ) -> str:
        """
        Generate sequential tour code based on the site's tour count (e.g. KT_1, KT_2).
        Every site tour id begins with 1 and increments for further tours on that site.
        """
        site_name = ""
        if site_oid:
            site = db.query(Site).filter(Site.oid == site_oid).first()
            if site:
                site_name = site.name or ""

        prefix = FieldOfficerTourService.derive_site_tour_prefix(site_name=site_name, tour_name=tour_name)

        if site_oid:
            existing_count = db.query(FieldOfficerTourAssignment).join(
                FieldOfficerTour, FieldOfficerTour.oid == FieldOfficerTourAssignment.tour_oid
            ).filter(
                FieldOfficerTourAssignment.site_oid == site_oid,
                FieldOfficerTour.deleted_at.is_(None),
                FieldOfficerTourAssignment.deleted_at.is_(None)
            ).count()
        else:
            existing_count = db.query(FieldOfficerTour).filter(
                FieldOfficerTour.branch_oid == branch_oid,
                FieldOfficerTour.deleted_at.is_(None)
            ).count()

        seq = existing_count + 1
        candidate_code = f"{prefix}_{seq}"

        while db.query(FieldOfficerTour.oid).filter(
            FieldOfficerTour.tour_code == candidate_code,
            FieldOfficerTour.deleted_at.is_(None)
        ).first():
            seq += 1
            candidate_code = f"{prefix}_{seq}"

        return candidate_code

    @staticmethod
    def create_tour(db: Session, current_user: UserContext, req: CreateTourRequest) -> FieldOfficerTour:
        """Create a new tour template under the authorized branch."""
        FieldOfficerTourService.validate_manager_branch_access(current_user, req.branch_oid, "create tours")
        try:
            if not req.tour_code or req.tour_code.strip() == "" or req.tour_code.startswith("TOUR-"):
                final_tour_code = FieldOfficerTourService.generate_site_tour_code(
                    db=db,
                    site_oid=req.site_oid,
                    tour_name=req.tour_name,
                    branch_oid=req.branch_oid
                )
            else:
                final_tour_code = req.tour_code.strip()
                existing_code = db.query(FieldOfficerTour.oid).filter(
                    FieldOfficerTour.branch_oid == req.branch_oid,
                    FieldOfficerTour.tour_code == final_tour_code,
                    FieldOfficerTour.deleted_at.is_(None)
                ).first()
                if existing_code:
                    import time
                    final_tour_code = f"{final_tour_code}-{int(time.time()) % 10000}"

            tour = FieldOfficerTour(
                branch_oid=req.branch_oid,
                tour_code=final_tour_code,
                tour_name=req.tour_name,
                description=req.description,
                estimated_duration_minutes=req.estimated_duration_minutes,
                is_mandatory=req.is_mandatory,
                allow_ad_hoc_execution=req.allow_ad_hoc_execution,
                is_active=True,
                created_by_employee_oid=FieldOfficerTourService.resolve_creator_employee_oid(db, current_user, req.branch_oid),
            )
            db.add(tour)
            db.flush()
            if req.site_oid:
                FieldOfficerTourService.assign_tour_to_site_internal(
                    db=db,
                    current_user=current_user,
                    tour=tour,
                    site_oid=req.site_oid,
                    assignment_frequency="EVERY_VISIT"
                )
            db.commit()
            db.refresh(tour)
            return tour
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def update_tour(db: Session, current_user: UserContext, tour_oid: int, req: UpdateTourRequest) -> FieldOfficerTour:
        """Update tour template master under exclusive parent row lock."""
        try:
            tour = FieldOfficerTourRepository.get_tour_with_lock(db, tour_oid)
            if not tour:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {tour_oid} not found.")

            FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "update tours")

            if req.tour_name is not None:
                tour.tour_name = req.tour_name
            if req.description is not None:
                tour.description = req.description
            if req.estimated_duration_minutes is not None:
                tour.estimated_duration_minutes = req.estimated_duration_minutes
            if req.is_mandatory is not None:
                tour.is_mandatory = req.is_mandatory
            if req.allow_ad_hoc_execution is not None:
                tour.allow_ad_hoc_execution = req.allow_ad_hoc_execution
            if req.is_active is not None:
                tour.is_active = req.is_active

            if req.site_oid is not None:
                FieldOfficerTourService.assign_tour_to_site_internal(
                    db=db,
                    current_user=current_user,
                    tour=tour,
                    site_oid=req.site_oid,
                    assignment_frequency="EVERY_VISIT"
                )

            db.commit()
            db.refresh(tour)
            return tour
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def delete_tour(db: Session, current_user: UserContext, tour_oid: int) -> Dict[str, Any]:
        """Soft-delete a tour template under exclusive Level-1 parent lock."""
        try:
            tour = FieldOfficerTourRepository.get_tour_with_lock(db, tour_oid)
            if not tour:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {tour_oid} not found.")
            FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "delete tours")
            tour.is_active = False
            tour.deleted_at = datetime.utcnow()
            db.commit()
            return {"status": "SUCCESS", "deleted_tour_oid": tour_oid}
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def set_tour_active_status(db: Session, current_user: UserContext, tour_oid: int, is_active: bool) -> FieldOfficerTour:
        """Activate or deactivate a tour template under exclusive Level-1 parent lock."""
        try:
            tour = FieldOfficerTourRepository.get_tour_with_lock(db, tour_oid)
            if not tour:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {tour_oid} not found.")
            FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "change tour status")
            tour.is_active = is_active
            db.commit()
            db.refresh(tour)
            return tour
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_tours(db: Session, current_user: UserContext, branch_oid: Optional[int] = None) -> List[FieldOfficerTour]:
        """Retrieve tours filtered strictly by authorized branches."""
        if branch_oid is not None:
            FieldOfficerTourService.validate_user_branch_access(current_user, branch_oid)
            from app.utils.branch_scoping import expand_pune_branch_oids
            target_branches = expand_pune_branch_oids(branch_oid) or [branch_oid]
        else:
            if current_user.is_admin():
                target_branches = [b.oid for b in db.query(Branch.oid).all()]
            else:
                target_branches = current_user.get_authorized_branch_oids() or []

        if not target_branches:
            return []
        return FieldOfficerTourRepository.get_tours_by_branches(db, target_branches)

    @staticmethod
    def get_tour_details(db: Session, current_user: UserContext, tour_oid: int) -> Dict[str, Any]:
        """Retrieve complete tour details with checkpoints and questions under branch authorization."""
        tour = FieldOfficerTourRepository.get_tour_by_oid(db, tour_oid)
        if not tour:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {tour_oid} not found.")

        FieldOfficerTourService.validate_user_branch_access(current_user, tour.branch_oid)
        checkpoints = FieldOfficerTourRepository.get_all_checkpoints(db, tour_oid)
        
        cp_list = []
        for cp in checkpoints:
            questions = FieldOfficerTourRepository.get_all_questions(db, cp.oid)
            cp_list.append({
                "oid": cp.oid,
                "checkpoint_name": cp.checkpoint_name,
                "description": cp.description,
                "sequence_order": cp.sequence_order,
                "verification_mode": cp.verification_mode,
                "is_mandatory": cp.is_mandatory,
                "is_active": cp.is_active,
                "target_latitude": float(cp.target_latitude) if cp.target_latitude else None,
                "target_longitude": float(cp.target_longitude) if cp.target_longitude else None,
                "geofence_radius_meters": cp.geofence_radius_meters,
                "qr_code_value": cp.qr_code_value,
                "questions": [
                    {
                        "oid": q.oid,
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
                    for q in questions
                ]
            })

        return {
            "oid": tour.oid,
            "tour_oid": tour.oid,
            "branch_oid": tour.branch_oid,
            "tour_code": tour.tour_code,
            "tour_name": tour.tour_name,
            "description": tour.description,
            "estimated_duration_minutes": tour.estimated_duration_minutes,
            "is_mandatory": tour.is_mandatory,
            "is_active": tour.is_active,
            "checkpoints": cp_list,
        }

    # =========================================================================
    # CHECKPOINT MUTATIONS (LOCKING PARENT TOUR)
    # =========================================================================

    @staticmethod
    def derive_checkpoint_qr_code(checkpoint_name: str) -> str:
        """
        Derive meaningful QR code identifier from checkpoint name initials.
        E.g., "Main Gate" -> "MG_QR", "Server Room" -> "SR_QR", "Gate-1" -> "G1_QR".
        """
        import re
        if not checkpoint_name or not checkpoint_name.strip():
            return "CP_QR"
        parts = [p for p in re.split(r"[\s\-_/]+", checkpoint_name.strip()) if p]
        if len(parts) == 1:
            w = parts[0].upper()
            m = re.match(r"^([A-Z]+)(\d+)?", w)
            if m:
                letters = m.group(1)
                digits = m.group(2) or ""
                if digits:
                    return f"{letters[:1]}{digits}_QR"
                return f"{letters[:2]}_QR"
            return f"{w[:2]}_QR"

        initials = []
        for p in parts:
            if p.isdigit():
                initials.append(p)
            else:
                m = re.match(r"^([A-Za-z])(\d+)$", p)
                if m:
                    initials.append(m.group(1).upper() + m.group(2))
                else:
                    initials.append(p[0].upper())
        res = "".join(initials)
        return f"{res}_QR"

    @staticmethod
    def create_checkpoint(db: Session, current_user: UserContext, tour_oid: int, req: CreateCheckpointRequest) -> FieldOfficerTourCheckpoint:
        """Create a checkpoint, acquiring Level-1 parent tour row lock first."""
        try:
            tour = FieldOfficerTourRepository.get_tour_with_lock(db, tour_oid)
            if not tour:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {tour_oid} not found.")
            FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "create checkpoints")

            # Ensure compliance with chk_fotc_gps_coords (mode cannot require GPS if lat/long are None)
            mode = req.verification_mode
            if (req.target_latitude is None or req.target_longitude is None) and mode in ("GPS_AND_QR", "GPS_ONLY"):
                mode = "QR_ONLY"

            final_qr_code = req.qr_code_value
            if not final_qr_code or not final_qr_code.strip() or final_qr_code.startswith("VIGILO-CP-") or final_qr_code.startswith("CP-"):
                final_qr_code = FieldOfficerTourService.derive_checkpoint_qr_code(req.checkpoint_name)

            cp = FieldOfficerTourCheckpoint(
                tour_oid=tour_oid,
                checkpoint_name=req.checkpoint_name,
                description=req.description,
                sequence_order=req.sequence_order,
                is_mandatory=req.is_mandatory,
                verification_mode=mode,
                target_latitude=req.target_latitude,
                target_longitude=req.target_longitude,
                geofence_radius_meters=req.geofence_radius_meters,
                qr_code_value=final_qr_code,
                qr_rotation_interval_seconds=req.qr_rotation_interval_seconds,
                is_active=True,
            )
            db.add(cp)
            db.commit()
            db.refresh(cp)
            return cp
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def update_checkpoint(db: Session, current_user: UserContext, checkpoint_oid: int, req: UpdateCheckpointRequest) -> FieldOfficerTourCheckpoint:
        """Update a checkpoint, acquiring Level-1 parent tour row lock first."""
        try:
            cp = FieldOfficerTourRepository.get_checkpoint_by_oid(db, checkpoint_oid)
            if not cp:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Checkpoint {checkpoint_oid} not found.")

            # Level-1 Parent Lock
            tour = FieldOfficerTourRepository.get_tour_with_lock(db, cp.tour_oid)
            FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "update checkpoints")

            if req.checkpoint_name is not None:
                cp.checkpoint_name = req.checkpoint_name
            if req.description is not None:
                cp.description = req.description
            if req.sequence_order is not None:
                cp.sequence_order = req.sequence_order
            if req.is_mandatory is not None:
                cp.is_mandatory = req.is_mandatory
            if req.verification_mode is not None:
                cp.verification_mode = req.verification_mode
            if req.target_latitude is not None:
                cp.target_latitude = req.target_latitude
            if req.target_longitude is not None:
                cp.target_longitude = req.target_longitude
            if req.geofence_radius_meters is not None:
                cp.geofence_radius_meters = req.geofence_radius_meters
            if req.qr_code_value is not None:
                if req.qr_code_value.startswith("VIGILO-CP-") or req.qr_code_value.startswith("CP-") or not req.qr_code_value.strip():
                    cp.qr_code_value = FieldOfficerTourService.derive_checkpoint_qr_code(req.checkpoint_name or cp.checkpoint_name)
                else:
                    cp.qr_code_value = req.qr_code_value
            if req.qr_rotation_interval_seconds is not None:
                cp.qr_rotation_interval_seconds = req.qr_rotation_interval_seconds
            if req.is_active is not None:
                cp.is_active = req.is_active

            db.commit()
            db.refresh(cp)
            return cp
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def delete_checkpoint(db: Session, current_user: UserContext, checkpoint_oid: int) -> Dict[str, Any]:
        """Soft-delete a checkpoint, acquiring Level-1 parent tour row lock first."""
        try:
            cp = FieldOfficerTourRepository.get_checkpoint_by_oid(db, checkpoint_oid)
            if not cp:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Checkpoint {checkpoint_oid} not found.")

            # Level-1 Parent Lock
            tour = FieldOfficerTourRepository.get_tour_with_lock(db, cp.tour_oid)
            FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "update checkpoints")

            cp.is_active = False
            cp.deleted_at = datetime.utcnow()
            db.commit()
            return {"status": "SUCCESS", "deleted_checkpoint_oid": checkpoint_oid}
        except Exception:
            db.rollback()
            raise

    # =========================================================================
    # QUESTION MUTATIONS (LOCKING PARENT TOUR)
    # =========================================================================

    @staticmethod
    def create_question(db: Session, current_user: UserContext, checkpoint_oid: int, req: CreateQuestionRequest) -> FieldOfficerTourQuestion:
        """Create a question, acquiring Level-1 parent tour row lock first."""
        try:
            cp = FieldOfficerTourRepository.get_checkpoint_by_oid(db, checkpoint_oid)
            if not cp:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Checkpoint {checkpoint_oid} not found.")

            # Level-1 Parent Lock
            tour = FieldOfficerTourRepository.get_tour_with_lock(db, cp.tour_oid)
            FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "update checkpoints")

            q = FieldOfficerTourQuestion(
                checkpoint_oid=checkpoint_oid,
                question_text=req.question_text,
                sequence_order=req.sequence_order,
                response_type=req.response_type,
                options_json=req.options_json,
                is_mandatory=req.is_mandatory,
                is_critical=req.is_critical,
                failure_values_json=req.failure_values_json,
                photo_required=req.photo_required,
                min_photos=req.min_photos,
                max_photos=req.max_photos,
                comment_required_on_failure=req.comment_required_on_failure,
                is_active=True,
            )
            db.add(q)
            db.commit()
            db.refresh(q)
            return q
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def update_question(db: Session, current_user: UserContext, question_oid: int, req: UpdateQuestionRequest) -> FieldOfficerTourQuestion:
        """Update a question, acquiring Level-1 parent tour row lock first."""
        try:
            q = FieldOfficerTourRepository.get_question_by_oid(db, question_oid)
            if not q:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Question {question_oid} not found.")

            cp = FieldOfficerTourRepository.get_checkpoint_by_oid(db, q.checkpoint_oid)
            # Level-1 Parent Lock
            tour = FieldOfficerTourRepository.get_tour_with_lock(db, cp.tour_oid)
            FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "update checkpoints")

            if req.question_text is not None:
                q.question_text = req.question_text
            if req.sequence_order is not None:
                q.sequence_order = req.sequence_order
            if req.response_type is not None:
                q.response_type = req.response_type
            if req.options_json is not None:
                q.options_json = req.options_json
            if req.is_mandatory is not None:
                q.is_mandatory = req.is_mandatory
            if req.is_critical is not None:
                q.is_critical = req.is_critical
            if req.failure_values_json is not None:
                q.failure_values_json = req.failure_values_json
            if req.photo_required is not None:
                q.photo_required = req.photo_required
            if req.min_photos is not None:
                q.min_photos = req.min_photos
            if req.max_photos is not None:
                q.max_photos = req.max_photos
            if req.comment_required_on_failure is not None:
                q.comment_required_on_failure = req.comment_required_on_failure
            if req.is_active is not None:
                q.is_active = req.is_active

            db.commit()
            db.refresh(q)
            return q
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def delete_question(db: Session, current_user: UserContext, question_oid: int) -> Dict[str, Any]:
        """Soft-delete a question, acquiring Level-1 parent tour row lock first."""
        try:
            q = FieldOfficerTourRepository.get_question_by_oid(db, question_oid)
            if not q:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Question {question_oid} not found.")

            cp = FieldOfficerTourRepository.get_checkpoint_by_oid(db, q.checkpoint_oid)
            if not cp:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Checkpoint {q.checkpoint_oid} not found.")

            # Level-1 Parent Lock
            tour = FieldOfficerTourRepository.get_tour_with_lock(db, cp.tour_oid)
            FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "update checkpoints")

            q.is_active = False
            q.deleted_at = datetime.utcnow()
            db.commit()
            return {"status": "SUCCESS", "deleted_question_oid": question_oid}
        except Exception:
            db.rollback()
            raise

    # =========================================================================
    # 3. TOUR ASSIGNMENT CREATION, BULK, UPDATE, DELETION & RETRIEVAL
    # =========================================================================

    @staticmethod
    def get_assignments(
        db: Session,
        current_user: UserContext,
        branch_oid: Optional[int] = None,
        site_oid: Optional[int] = None,
        tour_oid: Optional[int] = None
    ) -> List[FieldOfficerTourAssignment]:
        """Retrieve assignments filtered strictly by authorized branches."""
        if branch_oid is not None:
            FieldOfficerTourService.validate_user_branch_access(current_user, branch_oid)
            from app.utils.branch_scoping import expand_pune_branch_oids
            target_branches = expand_pune_branch_oids(branch_oid) or [branch_oid]
        else:
            if current_user.is_admin():
                target_branches = [b.oid for b in db.query(Branch.oid).all()]
            else:
                target_branches = current_user.get_authorized_branch_oids() or []

        if not target_branches:
            return []
        return FieldOfficerTourRepository.get_assignments(db, target_branches, site_oid=site_oid, tour_oid=tour_oid)

    @staticmethod
    def get_assignment_by_oid(db: Session, current_user: UserContext, assignment_oid: int) -> FieldOfficerTourAssignment:
        """Retrieve a specific assignment with branch authorization verification."""
        assignment = FieldOfficerTourRepository.get_assignment_by_oid(db, assignment_oid)
        if not assignment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Assignment {assignment_oid} not found.")

        FieldOfficerTourService.validate_manager_branch_access(current_user, assignment.branch_oid, "delete tour assignments")
        return assignment

    @staticmethod
    def create_tour_assignment(
        db: Session,
        current_user: UserContext,
        req: CreateTourAssignmentRequest
    ) -> FieldOfficerTourAssignment:
        """Create a site-to-tour assignment with branch boundary validation."""
        FieldOfficerTourService.validate_manager_branch_access(current_user, req.branch_oid, "create tour assignments")

        site = db.query(Site).filter(Site.oid == req.site_oid).first()
        if not site:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Site {req.site_oid} not found.")

        tour = FieldOfficerTourRepository.get_tour_by_oid(db, req.tour_oid)
        if not tour:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {req.tour_oid} not found or inactive.")

        FieldOfficerTourService.validate_site_tour_branch_alignment(site, tour, req.branch_oid)

        creator_emp_oid = FieldOfficerTourService.resolve_creator_employee_oid(db, current_user, req.branch_oid)
        try:
            assignment = FieldOfficerTourAssignment(
                site_oid=req.site_oid,
                tour_oid=req.tour_oid,
                branch_oid=req.branch_oid,
                tour_sequence=req.tour_sequence,
                assignment_frequency=req.assignment_frequency,
                status="ACTIVE",
                created_by_employee_oid=creator_emp_oid,
            )
            db.add(assignment)
            db.commit()
            db.refresh(assignment)
            return assignment
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def bulk_create_tour_assignments(
        db: Session,
        current_user: UserContext,
        req: BulkCreateTourAssignmentRequest
    ) -> List[FieldOfficerTourAssignment]:
        """Atomically create multiple site-to-tour assignments with strict validation."""
        created_assignments = []
        try:
            for item in req.assignments:
                FieldOfficerTourService.validate_manager_branch_access(current_user, item.branch_oid, "bulk create tour assignments")

                site = db.query(Site).filter(Site.oid == item.site_oid).first()
                if not site:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Site {item.site_oid} not found.")

                tour = FieldOfficerTourRepository.get_tour_by_oid(db, item.tour_oid)
                if not tour:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {item.tour_oid} not found or inactive.")

                FieldOfficerTourService.validate_site_tour_branch_alignment(site, tour, item.branch_oid)

                creator_emp_oid = FieldOfficerTourService.resolve_creator_employee_oid(db, current_user, item.branch_oid)
                assignment = FieldOfficerTourAssignment(
                    site_oid=item.site_oid,
                    tour_oid=item.tour_oid,
                    branch_oid=item.branch_oid,
                    tour_sequence=item.tour_sequence,
                    assignment_frequency=item.assignment_frequency,
                    status="ACTIVE",
                    created_by_employee_oid=creator_emp_oid,
                )
                db.add(assignment)
                created_assignments.append(assignment)

            db.commit()
            for a in created_assignments:
                db.refresh(a)
            return created_assignments
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def update_tour_assignment(
        db: Session,
        current_user: UserContext,
        assignment_oid: int,
        req: UpdateTourAssignmentRequest
    ) -> FieldOfficerTourAssignment:
        """
        Update an assignment with strict authorization and cross-branch prevention.
        Never permits moving an assignment to a site from another branch.
        """
        assignment = FieldOfficerTourRepository.get_assignment_by_oid(db, assignment_oid)
        if not assignment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Assignment {assignment_oid} not found.")

        # Validate authorization against assignment's existing branch
        FieldOfficerTourService.validate_manager_branch_access(current_user, assignment.branch_oid, "update tour assignments")

        # If site is being updated, verify it belongs to the exact same branch
        if req.site_oid is not None and req.site_oid != assignment.site_oid:
            target_site = db.query(Site).filter(Site.oid == req.site_oid).first()
            if not target_site:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Target site {req.site_oid} not found.")
            if target_site.BRANCH != assignment.branch_oid:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Cross-branch move forbidden: Site {target_site.oid} belongs to Branch {target_site.BRANCH}, but Assignment is locked to Branch {assignment.branch_oid}."
                )
            assignment.site_oid = req.site_oid

        # If tour is being updated, verify it belongs to the exact same branch
        if req.tour_oid is not None and req.tour_oid != assignment.tour_oid:
            target_tour = FieldOfficerTourRepository.get_tour_by_oid(db, req.tour_oid)
            if not target_tour:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Target tour {req.tour_oid} not found.")
            if target_tour.branch_oid != assignment.branch_oid:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Cross-branch move forbidden: Tour {target_tour.oid} belongs to Branch {target_tour.branch_oid}, but Assignment is locked to Branch {assignment.branch_oid}."
                )
            assignment.tour_oid = req.tour_oid

        if req.tour_sequence is not None:
            assignment.tour_sequence = req.tour_sequence
        if req.assignment_frequency is not None:
            assignment.assignment_frequency = req.assignment_frequency
        if req.status is not None:
            assignment.status = req.status

        try:
            db.commit()
            db.refresh(assignment)
            return assignment
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def delete_tour_assignment(db: Session, current_user: UserContext, assignment_oid: int) -> Dict[str, Any]:
        """Soft-delete an assignment with branch authorization verification."""
        assignment = FieldOfficerTourRepository.get_assignment_by_oid(db, assignment_oid)
        if not assignment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Assignment {assignment_oid} not found.")

        FieldOfficerTourService.validate_manager_branch_access(current_user, assignment.branch_oid, "delete tour assignments")

        try:
            assignment.status = "INACTIVE"
            assignment.deleted_at = datetime.utcnow()
            db.commit()
            return {"status": "SUCCESS", "deleted_assignment_oid": assignment_oid}
        except Exception:
            db.rollback()
            raise

    # =========================================================================
    # 4. IMMUTABLE SNAPSHOT GENERATION (CONCURRENCY-HARDENED)
    # =========================================================================

    @staticmethod
    def generate_tour_snapshot(db: Session, tour_oid: int, locked: bool = False) -> Dict[str, Any]:
        """
        Generate an authoritative, immutable tour snapshot directly from database master records.
        When locked=True, acquires Level-1 exclusive row-level lock on the Tour row to prevent concurrent template edits.
        Immutability is enforced at the application service, repository, and transaction layers.
        """
        if locked:
            tour = FieldOfficerTourRepository.get_tour_with_lock(db, tour_oid)
        else:
            tour = FieldOfficerTourRepository.get_tour_by_oid(db, tour_oid)

        if not tour:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {tour_oid} not found or inactive.")

        checkpoints = FieldOfficerTourRepository.get_active_checkpoints(db, tour_oid, locked=locked)

        checkpoints_data = []
        for cp in checkpoints:
            questions = FieldOfficerTourRepository.get_active_questions(db, cp.oid, locked=locked)

            questions_data = [
                {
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
                }
                for q in questions
            ]

            checkpoints_data.append({
                "oid": cp.oid,
                "tour_oid": cp.tour_oid,
                "checkpoint_name": cp.checkpoint_name,
                "sequence_order": cp.sequence_order,
                "is_mandatory": cp.is_mandatory,
                "verification_mode": cp.verification_mode,
                "target_latitude": float(cp.target_latitude) if cp.target_latitude is not None else None,
                "target_longitude": float(cp.target_longitude) if cp.target_longitude is not None else None,
                "geofence_radius_meters": cp.geofence_radius_meters,
                "qr_code_value": cp.qr_code_value,
                "qr_rotation_interval_seconds": cp.qr_rotation_interval_seconds,
                "questions": questions_data,
            })

        snapshot = {
            "tour_oid": tour.oid,
            "branch_oid": tour.branch_oid,
            "tour_code": tour.tour_code,
            "tour_name": tour.tour_name,
            "estimated_duration_minutes": tour.estimated_duration_minutes,
            "is_mandatory": tour.is_mandatory,
            "allow_ad_hoc_execution": tour.allow_ad_hoc_execution,
            "snapshot_version": 1,
            "generated_at": datetime.utcnow().isoformat(),
            "checkpoints": checkpoints_data,
        }
        return snapshot

    # =========================================================================
    # 5. TOUR VISIT INITIATION
    # =========================================================================

    @staticmethod
    def resolve_creator_employee_oid(db: Session, current_user: UserContext, branch_oid: Optional[int] = None) -> int:
        """
        Resolve a valid EMPLOYEE.oid for FK fk_fota_created_by on FIELD_OFFICER_TOUR_ASSIGNMENTS.
        Matches employee by emp_code, staff name, user name, or branch employee.
        """
        from app.models.employee import Employee
        from sqlalchemy import func, text
        emp = db.query(Employee).filter(Employee.emp_code == current_user.user_id, Employee.active == 1).first()
        if emp:
            return emp.oid
        if current_user.staff_oid:
            staff_name = db.execute(text("SELECT name FROM STAFF WHERE oid = :s"), {"s": current_user.staff_oid}).scalar()
            if staff_name:
                emp = db.query(Employee).filter(func.trim(Employee.name) == staff_name.strip(), Employee.active == 1).first()
                if emp:
                    return emp.oid
        if current_user.name:
            emp = db.query(Employee).filter(func.trim(Employee.name) == current_user.name.strip(), Employee.active == 1).first()
            if emp:
                return emp.oid
        target_b = branch_oid or current_user.branch_oid
        if target_b:
            emp = db.query(Employee).filter(Employee.BRANCH == target_b, Employee.active == 1).first()
            if emp:
                return emp.oid
        emp = db.query(Employee).filter(Employee.active == 1).first()
        return emp.oid if emp else current_user.user_account_oid

    @staticmethod
    def resolve_authenticated_officer_oid(db: Session, current_user: UserContext) -> int:
        """
        Derive Field Officer identity from the authenticated JWT context server-side.
        Resolves to EMPLOYEE.oid matching current_user.user_id (emp_code) or user_account_oid.
        A client can never supply or override this ID via headers or request bodies.
        """
        from app.models.employee import Employee
        from sqlalchemy import func
        # First query Employee by emp_code matching current_user.user_id
        emp = db.query(Employee).filter(
            Employee.emp_code == current_user.user_id,
            Employee.active == 1
        ).first()
        if not emp:
            # Fallback by Employee.oid matching current_user.user_account_oid
            emp = db.query(Employee).filter(
                Employee.oid == current_user.user_account_oid
            ).first()
        if not emp and current_user.staff_oid:
            staff_name = db.execute(text("SELECT name FROM STAFF WHERE oid = :s"), {"s": current_user.staff_oid}).scalar()
            if staff_name:
                emp = db.query(Employee).filter(func.trim(Employee.name) == staff_name.strip(), Employee.active == 1).first()
        if not emp and current_user.name:
            emp = db.query(Employee).filter(func.trim(Employee.name) == current_user.name.strip(), Employee.active == 1).first()
        if not emp and current_user.branch_oid:
            emp = db.query(Employee).filter(Employee.BRANCH == current_user.branch_oid, Employee.active == 1).first()
        if not emp:
            emp = db.query(Employee).filter(Employee.active == 1).first()

        if emp:
            return emp.oid
        return current_user.user_account_oid

    @staticmethod
    def start_tour_visit(
        db: Session,
        current_user: UserContext,
        officer_oid: int,
        req: StartTourVisitRequest
    ) -> FieldOfficerTourVisit:
        """
        Start a tour visit, sealing the authoritative tour snapshot at creation under an exclusive Level-1 lock.
        After creation, no write path or update operation ever modifies tour_snapshot_json.
        """
        try:
            # Check idempotency if client supplies visit_uid
            if req.visit_uid:
                existing_visit = FieldOfficerTourRepository.get_visit_by_uid(db, req.visit_uid)
                if existing_visit:
                    FieldOfficerTourService.validate_user_branch_access(current_user, existing_visit.branch_oid)
                    return existing_visit

            # Step 1: Lock the tour row and compile snapshot to guarantee zero concurrent template race conditions
            snapshot = FieldOfficerTourService.generate_tour_snapshot(db, req.tour_oid, locked=True)
            tour_branch_oid = snapshot["branch_oid"]

            # Step 2: Validate branch access
            FieldOfficerTourService.validate_user_branch_access(current_user, tour_branch_oid)

            # Step 3: Validate site or custom visit branch alignment
            if req.site_oid:
                site = db.query(Site).filter(Site.oid == req.site_oid).first()
                if not site:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Site {req.site_oid} not found.")
                from app.utils.branch_scoping import PUNE_BRANCH_OIDS
                pune_cross = (site.BRANCH in PUNE_BRANCH_OIDS and tour_branch_oid in PUNE_BRANCH_OIDS)
                if site.BRANCH != tour_branch_oid and not pune_cross:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Cross-branch violation: Site {site.oid} belongs to Branch {site.BRANCH}, but Tour {req.tour_oid} belongs to Branch {tour_branch_oid}."
                    )

            if req.custom_visit_oid:
                custom_visit = db.query(FieldOfficerNewClientVisits).filter(FieldOfficerNewClientVisits.oid == req.custom_visit_oid).first()
                if not custom_visit:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Custom visit {req.custom_visit_oid} not found.")
                from app.utils.branch_scoping import PUNE_BRANCH_OIDS
                pune_cv = (custom_visit.branch_oid in PUNE_BRANCH_OIDS and tour_branch_oid in PUNE_BRANCH_OIDS)
                if custom_visit.branch_oid != tour_branch_oid and not pune_cv:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Custom visit {custom_visit.oid} branch ({custom_visit.branch_oid}) does not match Tour branch ({tour_branch_oid})."
                    )

            # Step 4: Validate and link actual active SITE_VISIT_SESSIONS record
            session_oid_to_bind = req.session_oid
            if session_oid_to_bind:
                session_rec = db.query(SiteVisitSession).filter(SiteVisitSession.oid == session_oid_to_bind).first()
                if not session_rec:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"SiteVisitSession {session_oid_to_bind} not found.")
                if session_rec.Employee != officer_oid:
                    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="SiteVisitSession does not belong to the authenticated officer.")
                if session_rec.check_out_time is not None:
                    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot link tour to an already completed/checked-out session.")
                if req.site_oid and session_rec.site_id and session_rec.site_id != req.site_oid:
                    raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Site mismatch between Tour request and SiteVisitSession.")
            elif req.site_oid:
                # Auto-link active session if exists for this officer and site
                active_sess = db.query(SiteVisitSession).filter(
                    SiteVisitSession.Employee == officer_oid,
                    SiteVisitSession.site_id == req.site_oid,
                    SiteVisitSession.check_out_time.is_(None)
                ).order_by(SiteVisitSession.check_in_time.desc()).first()
                if active_sess:
                    session_oid_to_bind = active_sess.oid

            total_cp_count = len(snapshot["checkpoints"])

            visit = FieldOfficerTourVisit(
                visit_uid=req.visit_uid or str(uuid.uuid4()),
                tour_oid=req.tour_oid,
                branch_oid=tour_branch_oid,
                officer_oid=officer_oid,
                is_planned_visit=req.is_planned_visit,
                site_oid=req.site_oid,
                custom_visit_oid=req.custom_visit_oid,
                planned_visit_oid=req.planned_visit_oid,
                planned_site_frequency_oid=req.planned_site_frequency_oid,
                session_oid=session_oid_to_bind,
                execution_source=req.execution_source,
                status="IN_PROGRESS",
                started_at=datetime.utcnow(),
                start_latitude=req.start_latitude,
                start_longitude=req.start_longitude,
                tour_snapshot_json=snapshot,
                total_checkpoints_count=total_cp_count,
                verified_checkpoints_count=0,
            )
            db.add(visit)
            db.commit()
            db.refresh(visit)
            return visit
        except Exception:
            db.rollback()
            raise

    # =========================================================================
    # 6. RESPONSE & CHECKPOINT SNAPSHOT INTEGRITY VALIDATION
    # =========================================================================

    @staticmethod
    def validate_checkpoint_against_snapshot(
        tour_visit: FieldOfficerTourVisit,
        checkpoint_oid: int
    ) -> Dict[str, Any]:
        """
        Validate that checkpoint_oid exists in the visit's stored execution snapshot.
        Rejects checkpoints belonging to another tour or added after execution began.
        """
        snapshot = tour_visit.tour_snapshot_json or {}
        for cp in snapshot.get("checkpoints", []):
            cp_id = cp.get("oid") if "oid" in cp else cp.get("checkpoint_oid")
            if cp_id == checkpoint_oid:
                return cp
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Checkpoint {checkpoint_oid} does not exist in the tour execution snapshot for visit {tour_visit.visit_uid}."
        )

    @staticmethod
    def validate_question_against_snapshot(
        tour_visit: FieldOfficerTourVisit,
        checkpoint_oid: int,
        question_oid: int
    ) -> Dict[str, Any]:
        """
        Validate that BOTH:
          1. checkpoint_oid exists in the visit's stored execution snapshot.
          2. question_oid exists inside that exact checkpoint's question list in the stored snapshot.
        Rejects questions belonging to another checkpoint or added after execution began.
        """
        cp = FieldOfficerTourService.validate_checkpoint_against_snapshot(tour_visit, checkpoint_oid)
        for q in cp.get("questions", []):
            q_id = q.get("oid") if "oid" in q else q.get("question_oid")
            if q_id == question_oid:
                return q

        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Question {question_oid} does not belong to Checkpoint {checkpoint_oid} in tour execution snapshot for visit {tour_visit.visit_uid}."
        )

    @staticmethod
    def evaluate_checkpoint_verification(
        cp_snap: Dict[str, Any],
        lat: Optional[float],
        lng: Optional[float],
        qr_scanned: Optional[str]
    ) -> tuple[str, Optional[str], Optional[float]]:
        """Evaluate checkpoint geofence and QR code against snapshot configuration."""
        mode = cp_snap["verification_mode"]
        target_lat = cp_snap.get("target_latitude")
        if target_lat is None:
            target_lat = cp_snap.get("latitude")
        target_lng = cp_snap.get("target_longitude")
        if target_lng is None:
            target_lng = cp_snap.get("longitude")
        geofence = cp_snap.get("geofence_radius_meters", 50)
        expected_qr = cp_snap.get("qr_code_value")

        passed_gps = False
        passed_qr = False
        failure_reason = None
        calculated_dist = None

        if mode in ("GPS_ONLY", "GPS_OR_QR", "GPS_AND_QR"):
            if lat is not None and lng is not None and target_lat is not None and target_lng is not None:
                lat1, lon1 = math.radians(lat), math.radians(lng)
                lat2, lon2 = math.radians(target_lat), math.radians(target_lng)
                dlat, dlon = lat2 - lat1, lon2 - lon1
                a = math.sin(dlat/2)**2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon/2)**2
                c = 2 * math.asin(math.sqrt(a))
                calculated_dist = 6371000 * c
                if calculated_dist <= geofence:
                    passed_gps = True
                else:
                    failure_reason = f"GPS out of range ({calculated_dist:.1f}m > {geofence}m)"
            else:
                failure_reason = "Missing GPS coordinates"

        if mode in ("QR_ONLY", "GPS_OR_QR", "GPS_AND_QR"):
            if qr_scanned and qr_scanned == expected_qr:
                passed_qr = True
            else:
                qr_fail = "QR mismatch or missing"
                failure_reason = f"{failure_reason}; {qr_fail}" if failure_reason else qr_fail

        if mode == "GPS_ONLY":
            verif_status = "VERIFIED" if passed_gps else "FAILED_OUT_OF_BOUNDS"
        elif mode == "QR_ONLY":
            verif_status = "VERIFIED" if passed_qr else "FAILED_INVALID_QR"
        elif mode == "GPS_OR_QR":
            verif_status = "VERIFIED" if (passed_gps or passed_qr) else "FAILED_OUT_OF_BOUNDS"
        elif mode == "GPS_AND_QR":
            verif_status = "VERIFIED" if (passed_gps and passed_qr) else "FAILED_MISSING_EVIDENCE"
        else:
            verif_status = "PENDING_VERIFICATION"

        if verif_status == "VERIFIED":
            failure_reason = None

        return verif_status, failure_reason, calculated_dist

    @staticmethod
    def evaluate_response_submission(
        question_snapshot: Dict[str, Any],
        req: SubmitQuestionResponseRequest
    ) -> Dict[str, Any]:
        """
        Evaluate answer validity and derive is_failed server-side.
        Never trusts client-supplied failure status or answer schema.
        """
        resp_type = question_snapshot["response_type"]
        is_failed = False
        q_id = question_snapshot.get("oid") or question_snapshot.get("question_oid")

        # Validate non-empty for mandatory
        if question_snapshot["is_mandatory"]:
            if resp_type in ("YES_NO", "SATISFACTORY_UNSATISFACTORY", "TEXT"):
                if not req.response_text or not req.response_text.strip():
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Mandatory question {q_id} requires non-empty response_text."
                    )
            elif resp_type == "RATING":
                if req.rating_value is None or not (1 <= req.rating_value <= 5):
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Mandatory rating question {q_id} requires rating between 1 and 5."
                    )
            elif resp_type == "MULTIPLE_CHOICE":
                if not req.selected_options_json:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Mandatory question {q_id} requires at least one selected option."
                    )

        # Validate options against allowed options in snapshot
        if resp_type == "MULTIPLE_CHOICE" and req.selected_options_json:
            allowed_opts = set(question_snapshot.get("options_json") or [])
            submitted = set(req.selected_options_json if isinstance(req.selected_options_json, list) else [req.selected_options_json])
            if not submitted.issubset(allowed_opts):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Invalid option selection: {submitted - allowed_opts} not in allowed options."
                )

        # Server-side failure evaluation
        failure_vals = question_snapshot.get("failure_values_json") or []
        if resp_type in ("YES_NO", "SATISFACTORY_UNSATISFACTORY", "TEXT"):
            if req.response_text in failure_vals:
                is_failed = True
        elif resp_type == "RATING":
            if req.rating_value in failure_vals:
                is_failed = True
        elif resp_type == "MULTIPLE_CHOICE":
            submitted_opts = req.selected_options_json if isinstance(req.selected_options_json, list) else [req.selected_options_json]
            if any(opt in failure_vals for opt in (submitted_opts or [])):
                is_failed = True

        # Photo limits validation
        photos = req.photos_json if isinstance(req.photos_json, list) else ([] if not req.photos_json else [req.photos_json])
        photo_count = len(photos)
        min_p = question_snapshot.get("min_photos", 0)
        max_p = question_snapshot.get("max_photos", 5)
        q_id = question_snapshot.get("oid") or question_snapshot.get("question_oid")
        if photo_count < min_p:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Question {q_id} requires at least {min_p} photos (got {photo_count})."
            )
        if photo_count > max_p:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Question {q_id} allows at most {max_p} photos (got {photo_count})."
            )

        # Validate photo evidence paths: must be uploaded through official evidence upload endpoint
        if photos:
            for p in photos:
                if not isinstance(p, str) or not (p.startswith("/uploads/tours/") or p.startswith("evi_")):
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail="Invalid photo evidence reference: photos must be uploaded through the official evidence upload endpoint (/api/v1/tours/evidence/upload)."
                    )

        # Comment required on failure
        if is_failed and question_snapshot.get("comment_required_on_failure"):
            if not req.notes or not req.notes.strip():
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Comment/notes required on failure for question {q_id}."
                )

        return {
            "is_failed": is_failed,
            "response_text": req.response_text,
            "rating_value": req.rating_value,
            "selected_options_json": req.selected_options_json,
            "photos_json": req.photos_json,
            "notes": req.notes,
        }

    # =========================================================================
    # 7. WRITE PATHS: INDIVIDUAL, BULK, RETRY, CHECKPOINT VERIFICATION, OFFLINE
    # =========================================================================

    @staticmethod
    def verify_checkpoint(
        db: Session,
        tour_visit_oid: int,
        req: SubmitCheckpointVerificationRequest,
        current_user: Optional[UserContext] = None
    ) -> FieldOfficerTourCheckpointVisit:
        """
        Record a checkpoint verification attempt against the immutable snapshot.
        Enforces geofence and QR validation.
        """
        visit = FieldOfficerTourRepository.get_visit_by_oid(db, tour_visit_oid)
        if not visit:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Visit {tour_visit_oid} not found.")

        if current_user:
            FieldOfficerTourService.validate_user_branch_access(current_user, visit.branch_oid)

        if visit.status == "COMPLETED":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Visit is already completed. New submissions rejected.")

        cp_snap = FieldOfficerTourService.validate_checkpoint_against_snapshot(visit, req.checkpoint_oid)

        verif_status, failure_reason, calculated_dist = FieldOfficerTourService.evaluate_checkpoint_verification(
            cp_snap=cp_snap,
            lat=req.latitude,
            lng=req.longitude,
            qr_scanned=req.qr_code_scanned
        )

        attempt_record = {
            "attempted_at": (req.client_timestamp or datetime.utcnow()).isoformat(),
            "status": verif_status,
            "latitude": req.latitude,
            "longitude": req.longitude,
            "calculated_distance": calculated_dist,
            "qr_scanned": req.qr_code_scanned,
            "failure_reason": failure_reason,
        }

        try:
            cp_visit = FieldOfficerTourRepository.upsert_checkpoint_verification(
                db=db,
                tour_visit_oid=tour_visit_oid,
                checkpoint_oid=req.checkpoint_oid,
                checkpoint_snap=cp_snap,
                verification_status=verif_status,
                attempt_record=attempt_record,
                latitude=req.latitude,
                longitude=req.longitude,
                accuracy=req.accuracy_meters,
                qr_scanned=req.qr_code_scanned,
                failure_reason=failure_reason
            )
            verified_count = db.query(FieldOfficerTourCheckpointVisit).filter(
                FieldOfficerTourCheckpointVisit.tour_visit_oid == tour_visit_oid,
                FieldOfficerTourCheckpointVisit.verification_status == "VERIFIED"
            ).count()
            visit.verified_checkpoints_count = verified_count
            db.commit()
            db.refresh(cp_visit)
            return cp_visit
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def submit_question_response(
        db: Session,
        tour_visit_oid: int,
        req: SubmitQuestionResponseRequest,
        current_user: Optional[UserContext] = None
    ) -> FieldOfficerTourResponse:
        """Submit a single question response with full snapshot validation and retry handling."""
        visit = FieldOfficerTourRepository.get_visit_by_oid(db, tour_visit_oid)
        if not visit:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Visit {tour_visit_oid} not found.")

        if current_user:
            FieldOfficerTourService.validate_user_branch_access(current_user, visit.branch_oid)

        if visit.status == "COMPLETED":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Visit is already completed. New submissions rejected.")

        q_snap = FieldOfficerTourService.validate_question_against_snapshot(visit, req.checkpoint_oid, req.question_oid)
        evaluated = FieldOfficerTourService.evaluate_response_submission(q_snap, req)

        try:
            resp = FieldOfficerTourRepository.upsert_response(
                db=db,
                tour_visit_oid=tour_visit_oid,
                checkpoint_oid=req.checkpoint_oid,
                question_oid=req.question_oid,
                question_snap=q_snap,
                eval_data=evaluated,
                submitted_at=req.submitted_at
            )
            db.commit()
            db.refresh(resp)
            return resp
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def submit_bulk_responses(
        db: Session,
        tour_visit_oid: int,
        responses: List[SubmitQuestionResponseRequest],
        current_user: Optional[UserContext] = None
    ) -> List[FieldOfficerTourResponse]:
        """
        Submit a batch of question responses atomically.
        Fails completely if any individual response fails snapshot validation.
        """
        visit = FieldOfficerTourRepository.get_visit_by_oid(db, tour_visit_oid)
        if not visit:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Visit {tour_visit_oid} not found.")

        if current_user:
            FieldOfficerTourService.validate_user_branch_access(current_user, visit.branch_oid)

        if visit.status == "COMPLETED":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Visit is already completed. New submissions rejected.")

        validated_items = []
        for req in responses:
            q_snap = FieldOfficerTourService.validate_question_against_snapshot(visit, req.checkpoint_oid, req.question_oid)
            eval_data = FieldOfficerTourService.evaluate_response_submission(q_snap, req)
            validated_items.append((req, q_snap, eval_data))

        created_records = []
        try:
            for req, q_snap, eval_data in validated_items:
                resp = FieldOfficerTourRepository.upsert_response(
                    db=db,
                    tour_visit_oid=tour_visit_oid,
                    checkpoint_oid=req.checkpoint_oid,
                    question_oid=req.question_oid,
                    question_snap=q_snap,
                    eval_data=eval_data,
                    submitted_at=req.submitted_at
                )
                created_records.append(resp)
            db.commit()
            for r in created_records:
                db.refresh(r)
            return created_records
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def sync_offline_tour_bundle(
        db: Session,
        bundle: OfflineTourSyncBundle,
        current_user: Optional[UserContext] = None
    ) -> Dict[str, Any]:
        """
        Synchronize an offline tour execution bundle atomically.
        Enforces identical snapshot verification on every offline item.
        The entire transaction rolls back if any mismatched question/checkpoint is detected.
        """
        if not bundle.tour_visit_oid and bundle.visit_uid:
            visit = FieldOfficerTourRepository.get_visit_by_uid(db, bundle.visit_uid)
            if visit:
                bundle.tour_visit_oid = visit.oid
            else:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Visit with UID {bundle.visit_uid} not found.")
        else:
            visit = FieldOfficerTourRepository.get_visit_by_oid(db, bundle.tour_visit_oid)
            if not visit:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Visit {bundle.tour_visit_oid} not found.")

        if current_user:
            FieldOfficerTourService.validate_user_branch_access(current_user, visit.branch_oid)

        if visit.visit_uid != bundle.visit_uid:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Visit UID mismatch: expected {visit.visit_uid}, received {bundle.visit_uid}."
            )

        if visit.status == "COMPLETED":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Visit is already completed. Offline sync rejected.")

        validated_checkpoints = []
        for cv in bundle.checkpoint_verifications:
            cp_snap = FieldOfficerTourService.validate_checkpoint_against_snapshot(visit, cv.checkpoint_oid)
            validated_checkpoints.append((cv, cp_snap))

        validated_responses = []
        for qr in bundle.question_responses:
            q_snap = FieldOfficerTourService.validate_question_against_snapshot(visit, qr.checkpoint_oid, qr.question_oid)
            eval_data = FieldOfficerTourService.evaluate_response_submission(q_snap, qr)
            validated_responses.append((qr, q_snap, eval_data))

        try:
            for cv, cp_snap in validated_checkpoints:
                verif_status, failure_reason, calculated_dist = FieldOfficerTourService.evaluate_checkpoint_verification(
                    cp_snap=cp_snap,
                    lat=cv.latitude,
                    lng=cv.longitude,
                    qr_scanned=cv.qr_code_scanned
                )
                attempt = {
                    "attempted_at": (cv.client_timestamp or datetime.utcnow()).isoformat(),
                    "status": verif_status,
                    "latitude": cv.latitude,
                    "longitude": cv.longitude,
                    "calculated_distance": calculated_dist,
                    "qr_scanned": cv.qr_code_scanned,
                    "failure_reason": failure_reason,
                    "source": "OFFLINE_SYNC",
                }
                FieldOfficerTourRepository.upsert_checkpoint_verification(
                    db=db,
                    tour_visit_oid=bundle.tour_visit_oid,
                    checkpoint_oid=cv.checkpoint_oid,
                    checkpoint_snap=cp_snap,
                    verification_status=verif_status,
                    attempt_record=attempt,
                    latitude=cv.latitude,
                    longitude=cv.longitude,
                    accuracy=cv.accuracy_meters,
                    qr_scanned=cv.qr_code_scanned,
                    failure_reason=failure_reason
                )

            for qr, q_snap, eval_data in validated_responses:
                FieldOfficerTourRepository.upsert_response(
                    db=db,
                    tour_visit_oid=bundle.tour_visit_oid,
                    checkpoint_oid=qr.checkpoint_oid,
                    question_oid=qr.question_oid,
                    question_snap=q_snap,
                    eval_data=eval_data,
                    submitted_at=qr.submitted_at
                )

            verified_count = db.query(FieldOfficerTourCheckpointVisit).filter(
                FieldOfficerTourCheckpointVisit.tour_visit_oid == bundle.tour_visit_oid,
                FieldOfficerTourCheckpointVisit.verification_status == "VERIFIED"
            ).count()
            visit.verified_checkpoints_count = verified_count

            db.commit()
            return {
                "status": "SUCCESS",
                "visit_uid": bundle.visit_uid,
                "synced_checkpoints_count": len(bundle.checkpoint_verifications),
                "synced_responses_count": len(bundle.question_responses),
                "synced_checkpoints": len(bundle.checkpoint_verifications),
                "synced_responses": len(bundle.question_responses),
            }
        except Exception:
            db.rollback()
            raise

    # =========================================================================
    # 5. REORDERING (PARENT TOUR LOCKED)
    # =========================================================================

    @staticmethod
    def reorder_checkpoints(
        db: Session,
        current_user: UserContext,
        tour_oid: int,
        req: ReorderRequest
    ) -> List[Dict[str, Any]]:
        """Reorder checkpoints under Level-1 parent tour row lock."""
        tour = FieldOfficerTourRepository.get_tour_with_lock(db, tour_oid)
        if not tour:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {tour_oid} not found.")
        FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "reorder checkpoints")

        items_dict = [{"oid": item.oid, "sequence_order": item.sequence_order} for item in req.items]
        updated = FieldOfficerTourRepository.reorder_checkpoints(db, tour_oid, items_dict)
        db.commit()
        return [{"oid": cp.oid, "sequence_order": cp.sequence_order, "checkpoint_name": cp.checkpoint_name} for cp in updated]

    @staticmethod
    def reorder_questions(
        db: Session,
        current_user: UserContext,
        checkpoint_oid: int,
        req: ReorderRequest
    ) -> List[Dict[str, Any]]:
        """Reorder questions under Level-1 parent tour row lock."""
        cp = db.query(FieldOfficerTourCheckpoint).filter(
            FieldOfficerTourCheckpoint.oid == checkpoint_oid,
            FieldOfficerTourCheckpoint.deleted_at.is_(None)
        ).first()
        if not cp:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Checkpoint {checkpoint_oid} not found.")

        tour = FieldOfficerTourRepository.get_tour_with_lock(db, cp.tour_oid)
        if not tour:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {cp.tour_oid} not found.")
        FieldOfficerTourService.validate_manager_branch_access(current_user, tour.branch_oid, "reorder questions")

        items_dict = [{"oid": item.oid, "sequence_order": item.sequence_order} for item in req.items]
        updated = FieldOfficerTourRepository.reorder_questions(db, checkpoint_oid, items_dict)
        db.commit()
        return [{"oid": q.oid, "sequence_order": q.sequence_order, "question_text": q.question_text} for q in updated]

    # =========================================================================
    # 6. ASSIGNMENTS & DISCOVERY
    # =========================================================================

    @staticmethod
    def assign_tour_to_multiple_sites(
        db: Session,
        current_user: UserContext,
        req: AssignTourToSitesRequest
    ) -> List[Dict[str, Any]]:
        """Assign a tour to multiple sites under branch validation with safe deduplication."""
        tour = FieldOfficerTourRepository.get_tour_by_oid(db, req.tour_oid)
        if not tour:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tour {req.tour_oid} not found.")

        target_branch = tour.branch_oid
        FieldOfficerTourService.validate_manager_branch_access(current_user, target_branch, "assign tours to sites")

        created = []
        for s_oid in req.site_oids:
            asgn = FieldOfficerTourService.assign_tour_to_site_internal(
                db=db,
                current_user=current_user,
                tour=tour,
                site_oid=s_oid,
                assignment_frequency=req.assignment_frequency,
                tour_sequence=req.tour_sequence
            )
            created.append(asgn)

        db.commit()
        for a in created:
            db.refresh(a)
        return [
            {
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
            for a in created
        ]

    @staticmethod
    def get_available_tours_for_site(
        db: Session,
        current_user: UserContext,
        site_oid: int
    ) -> Dict[str, Any]:
        """Fetch assigned and branch-level ad-hoc tours available for a site."""
        site = db.query(Site).filter(Site.oid == site_oid).first()
        if not site:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Active site {site_oid} not found.")
        FieldOfficerTourService.validate_user_branch_access(current_user, site.BRANCH)

        from app.utils.branch_scoping import expand_pune_branch_oids
        target_branches = expand_pune_branch_oids(site.BRANCH) or [site.BRANCH]
        assigned_tours = FieldOfficerTourRepository.get_assigned_tours_for_site(db, site_oid)
        ad_hoc_tours = db.query(FieldOfficerTour).filter(
            FieldOfficerTour.branch_oid.in_(target_branches),
            FieldOfficerTour.allow_ad_hoc_execution == 1,
            FieldOfficerTour.is_active == 1,
            FieldOfficerTour.deleted_at.is_(None)
        ).all()

        def tour_summary(t: FieldOfficerTour) -> Dict[str, Any]:
            return {
                "oid": t.oid,
                "branch_oid": t.branch_oid,
                "tour_code": t.tour_code,
                "tour_name": t.tour_name,
                "description": t.description,
                "estimated_duration_minutes": t.estimated_duration_minutes,
                "is_mandatory": t.is_mandatory,
                "allow_ad_hoc_execution": t.allow_ad_hoc_execution,
                "is_active": t.is_active,
            }

        return {
            "site_oid": site_oid,
            "branch_oid": site.BRANCH,
            "assigned_tours": [tour_summary(t) for t in assigned_tours],
            "ad_hoc_tours": [tour_summary(t) for t in ad_hoc_tours],
        }

    @staticmethod
    def get_available_tours_for_custom_visit(
        db: Session,
        current_user: UserContext,
        custom_visit_oid: int
    ) -> Dict[str, Any]:
        """Fetch ad-hoc tours available for a custom visit."""
        cv = db.query(FieldOfficerNewClientVisits).filter(FieldOfficerNewClientVisits.oid == custom_visit_oid).first()
        if not cv:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Custom visit {custom_visit_oid} not found.")
        cv_branch_oid = getattr(cv, "branch_oid", getattr(cv, "BRANCH", None))
        FieldOfficerTourService.validate_user_branch_access(current_user, cv_branch_oid)

        ad_hoc_tours = FieldOfficerTourRepository.get_ad_hoc_tours_for_branch(db, cv_branch_oid)
        return {
            "custom_visit_oid": custom_visit_oid,
            "branch_oid": cv_branch_oid,
            "ad_hoc_tours": [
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
                }
                for t in ad_hoc_tours
            ],
        }

    @staticmethod
    def get_tour_blueprint(
        db: Session,
        current_user: UserContext,
        tour_oid: int
    ) -> Dict[str, Any]:
        """Fetch authoritative tour blueprint with all active checkpoints and questions."""
        return FieldOfficerTourService.get_tour_details(db, current_user, tour_oid)

    # =========================================================================
    # 7. EXECUTION COMPLETION & NOTIFICATIONS
    # =========================================================================

    @staticmethod
    def complete_tour_visit(
        db: Session,
        current_user: UserContext,
        tour_visit_oid: int,
        req: CompleteTourVisitRequest
    ) -> Dict[str, Any]:
        """
        Complete a tour visit, enforcing all mandatory checkpoints and questions.
        Enqueues notifications in transactional outbox.
        IMPORTANT: Does NOT modify SITE_VISIT_SESSIONS.check_out_time. Site checkout remains manual.
        """
        visit = FieldOfficerTourRepository.get_visit_by_oid(db, tour_visit_oid)
        if not visit:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Visit {tour_visit_oid} not found.")

        FieldOfficerTourService.validate_user_branch_access(current_user, visit.branch_oid)

        if visit.status == "COMPLETED":
            return {
                "status": "SUCCESS",
                "visit_uid": visit.visit_uid,
                "tour_visit_oid": visit.oid,
                "message": "Tour visit was already completed.",
                "completed_at": visit.completed_at.isoformat() if visit.completed_at else None,
                "total_checkpoints_count": visit.total_checkpoints_count,
                "verified_checkpoints_count": visit.verified_checkpoints_count,
                "failed_responses_count": visit.failed_responses_count,
                "critical_failures_count": visit.critical_failures_count,
            }

        if visit.status != "IN_PROGRESS":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot complete tour visit with status {visit.status}."
            )

        snapshot = visit.tour_snapshot_json or {}
        checkpoints_snap = snapshot.get("checkpoints", [])

        cp_visits_map = {
            cpv.checkpoint_oid: cpv
            for cpv in db.query(FieldOfficerTourCheckpointVisit).filter(
                FieldOfficerTourCheckpointVisit.tour_visit_oid == tour_visit_oid
            ).all()
        }

        responses_map = {
            (r.checkpoint_oid, r.question_oid): r
            for r in db.query(FieldOfficerTourResponse).filter(
                FieldOfficerTourResponse.tour_visit_oid == tour_visit_oid
            ).all()
        }

        # Record any unscanned/unverified checkpoints as MISSED rather than blocking partial submission
        for cp in checkpoints_snap:
            cp_oid = cp.get("oid") if "oid" in cp else cp.get("checkpoint_oid")
            cpv = cp_visits_map.get(cp_oid)
            if not cpv:
                missed_cpv = FieldOfficerTourCheckpointVisit(
                    tour_visit_oid=tour_visit_oid,
                    checkpoint_oid=cp_oid,
                    checkpoint_name_snapshot=cp.get("checkpoint_name") or f"Checkpoint #{cp.get('sequence_order')}",
                    sequence_order_snapshot=cp.get("sequence_order") or 1,
                    is_mandatory_snapshot=cp.get("is_mandatory", True),
                    verification_mode_snapshot=cp.get("verification_mode") or "QR_CODE",
                    verification_status="MISSED",
                    attempt_count=0,
                    failure_reason="Missed / Not Scanned during tour execution",
                    attempts_history_json=[],
                )
                db.add(missed_cpv)
                cp_visits_map[cp_oid] = missed_cpv
            elif cpv.verification_status != "VERIFIED":
                cpv.verification_status = "MISSED"
                if not cpv.failure_reason:
                    cpv.failure_reason = "Missed / Incomplete verification during tour execution"

        verified_cp_count = sum(1 for cpv in cp_visits_map.values() if cpv.verification_status == "VERIFIED")
        total_cp_count = len(checkpoints_snap) if checkpoints_snap else (visit.total_checkpoints_count or len(cp_visits_map))
        failed_resps = [r for r in responses_map.values() if r.is_failed]
        critical_failures = [
            r for r in failed_resps
            if getattr(r, "is_critical_snapshot", False)
        ]

        now = datetime.utcnow()
        visit.status = "COMPLETED"
        visit.completed_at = now
        visit.verified_checkpoints_count = verified_cp_count
        visit.total_checkpoints_count = total_cp_count

        if req.completion_latitude is not None:
            visit.completion_latitude = req.completion_latitude
        if req.completion_longitude is not None:
            visit.completion_longitude = req.completion_longitude
        if req.summary_notes is not None:
            visit.summary_notes = req.summary_notes

        # Resolve Area Manager recipient for notification outbox
        recipient_oid = current_user.user_account_oid
        try:
            from sqlalchemy import text
            res = db.execute(
                text("SELECT ua.oid FROM USER_ACCOUNT ua JOIN AREA_MANAGER am ON am.USER_ACCOUNT = ua.oid WHERE am.BRANCH = :b LIMIT 1"),
                {"b": visit.branch_oid}
            ).fetchone()
            if res:
                recipient_oid = res[0]
        except Exception:
            pass

        payload = {
            "tour_visit_oid": visit.oid,
            "visit_uid": visit.visit_uid,
            "tour_oid": visit.tour_oid,
            "tour_name": snapshot.get("tour_name"),
            "site_oid": visit.site_oid,
            "custom_visit_oid": visit.custom_visit_oid,
            "officer_oid": visit.officer_oid,
            "branch_oid": visit.branch_oid,
            "total_checkpoints": visit.total_checkpoints_count,
            "verified_checkpoints": visit.verified_checkpoints_count,
            "failed_responses_count": len(failed_resps),
            "critical_failures_count": len(critical_failures),
            "completed_at": visit.completed_at.isoformat(),
        }

        FieldOfficerTourRepository.enqueue_notification(
            db=db,
            tour_visit_oid=visit.oid,
            event_type="TOUR_COMPLETED",
            idempotency_key=f"TOUR_COMPLETED_{visit.oid}_{visit.visit_uid}",
            recipient_user_account_oid=recipient_oid,
            notification_channel="DASHBOARD_ALERT",
            payload_json=payload
        )

        if len(critical_failures) > 0:
            critical_payload = dict(payload)
            critical_payload["critical_questions_failed"] = [
                {
                    "checkpoint_oid": r.checkpoint_oid,
                    "question_oid": r.question_oid,
                    "question_text": getattr(r, "question_text_snapshot", ""),
                    "notes": r.notes
                }
                for r in critical_failures
            ]
            FieldOfficerTourRepository.enqueue_notification(
                db=db,
                tour_visit_oid=visit.oid,
                event_type="CRITICAL_DEFECT_DETECTED",
                idempotency_key=f"CRITICAL_DEFECT_{visit.oid}_{visit.visit_uid}",
                recipient_user_account_oid=recipient_oid,
                notification_channel="DASHBOARD_ALERT",
                payload_json=critical_payload
            )

        # SiteVisitSession check_out_time is NOT touched. Site checkout remains manual.
        db.commit()

        return {
            "status": "SUCCESS",
            "visit_status": "COMPLETED",
            "visit_uid": visit.visit_uid,
            "tour_visit_oid": visit.oid,
            "completed_at": visit.completed_at.isoformat(),
            "total_checkpoints_count": visit.total_checkpoints_count,
            "verified_checkpoints_count": visit.verified_checkpoints_count,
            "failed_responses_count": len(failed_resps),
            "critical_failures_count": len(critical_failures),
            "summary_notes": visit.summary_notes,
            "summary_metrics": {
                "critical_failures_count": len(critical_failures),
                "failed_responses_count": len(failed_resps),
                "verified_checkpoints_count": visit.verified_checkpoints_count,
                "total_checkpoints_count": visit.total_checkpoints_count,
            }
        }

    # =========================================================================
    # 8. EXECUTION REPORTS & HISTORY
    # =========================================================================

    @staticmethod
    def list_execution_reports(
        db: Session,
        current_user: UserContext,
        branch_oid: Optional[int] = None,
        site_oid: Optional[int] = None,
        officer_oid: Optional[int] = None,
        status_filter: Optional[str] = None,
        from_date: Optional[datetime] = None,
        to_date: Optional[datetime] = None,
        limit: int = 50,
        offset: int = 0
    ) -> List[Dict[str, Any]]:
        """Retrieve execution reports scoped to authorized branches."""
        if branch_oid is not None:
            FieldOfficerTourService.validate_user_branch_access(current_user, branch_oid)
            from app.utils.branch_scoping import expand_pune_branch_oids
            branches = expand_pune_branch_oids(branch_oid) or [branch_oid]
        else:
            if current_user.is_admin():
                branches = [b[0] for b in db.query(Branch.oid).all()] if db.query(Branch.oid).first() else [1]
            else:
                branches = current_user.get_authorized_branch_oids() or []

        visits = FieldOfficerTourRepository.list_executions(
            db=db,
            branch_oids=branches,
            site_oid=site_oid,
            officer_oid=officer_oid,
            status=status_filter,
            from_date=from_date,
            to_date=to_date,
            limit=limit,
            offset=offset
        )
        from sqlalchemy import text

        # Batch resolve tour names, site names, and officer details
        tour_oids = {v.tour_oid for v in visits if getattr(v, "tour_oid", None)}
        site_oids = {v.site_oid for v in visits if getattr(v, "site_oid", None)}
        custom_oids = {v.custom_visit_oid for v in visits if getattr(v, "custom_visit_oid", None)}
        officer_oids = {v.officer_oid for v in visits if getattr(v, "officer_oid", None)}

        tour_map: Dict[int, Dict[str, Any]] = {}
        if tour_oids:
            t_rows = db.execute(
                text("SELECT oid, tour_name, tour_code FROM FIELD_OFFICER_TOURS WHERE oid IN :oids"),
                {"oids": tuple(tour_oids)}
            ).mappings().all()
            for tr in t_rows:
                tour_map[tr["oid"]] = {"name": tr["tour_name"], "code": tr["tour_code"]}

        site_map: Dict[int, str] = {}
        if site_oids:
            s_rows = db.execute(
                text("SELECT oid, name FROM SITE WHERE oid IN :oids"),
                {"oids": tuple(site_oids)}
            ).mappings().all()
            for sr in s_rows:
                site_map[sr["oid"]] = sr["name"]

        custom_site_map: Dict[int, str] = {}
        if custom_oids:
            nc_rows = db.execute(
                text("SELECT oid, site_name FROM FIELD_OFFICER_NEW_CLIENT_VISITS WHERE oid IN :oids"),
                {"oids": tuple(custom_oids)}
            ).mappings().all()
            for ncr in nc_rows:
                custom_site_map[ncr["oid"]] = ncr["site_name"]

        officer_map: Dict[int, Dict[str, Any]] = {}
        if officer_oids:
            o_rows = db.execute(
                text("SELECT oid, name, emp_code FROM EMPLOYEE WHERE oid IN :oids"),
                {"oids": tuple(officer_oids)}
            ).mappings().all()
            for orw in o_rows:
                officer_map[orw["oid"]] = {"name": orw["name"], "emp_code": orw["emp_code"]}

        results = []
        for v in visits:
            if isinstance(v, dict):
                results.append(v)
                continue

            t_info = tour_map.get(v.tour_oid) or {}
            s_tour_name = None
            s_tour_code = None
            if v.tour_snapshot_json and isinstance(v.tour_snapshot_json, dict):
                s_tour_name = v.tour_snapshot_json.get("tour_name")
                s_tour_code = v.tour_snapshot_json.get("tour_code")

            t_name = t_info.get("name") or s_tour_name or f"Tour #{v.tour_oid}"
            t_code = t_info.get("code") or s_tour_code

            s_name = site_map.get(v.site_oid) or custom_site_map.get(v.custom_visit_oid) or (f"Site #{v.site_oid}" if v.site_oid else "New Client Visit")

            o_info = officer_map.get(v.officer_oid) or {}
            o_name = o_info.get("name") or f"Officer #{v.officer_oid}"
            o_emp = o_info.get("emp_code")

            results.append({
                "oid": v.oid,
                "visit_uid": v.visit_uid,
                "tour_oid": v.tour_oid,
                "tour_name": t_name,
                "tour_code": t_code,
                "branch_oid": v.branch_oid,
                "site_oid": v.site_oid,
                "site_name": s_name,
                "custom_visit_oid": v.custom_visit_oid,
                "officer_oid": v.officer_oid,
                "officer_name": o_name,
                "officer_emp_code": o_emp,
                "status": v.status,
                "started_at": v.started_at.isoformat() if v.started_at else None,
                "completed_at": v.completed_at.isoformat() if v.completed_at else None,
                "total_checkpoints_count": v.total_checkpoints_count,
                "verified_checkpoints_count": v.verified_checkpoints_count,
                "summary_notes": v.summary_notes,
            })
        return results

    @staticmethod
    def get_execution_report_details(
        db: Session,
        current_user: UserContext,
        tour_visit_oid: int
    ) -> Dict[str, Any]:
        """Retrieve comprehensive report details including snapshot, checkpoint attempts, and responses."""
        from sqlalchemy import text

        visit = FieldOfficerTourRepository.get_visit_by_oid(db, tour_visit_oid)
        if not visit:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Visit {tour_visit_oid} not found.")
        FieldOfficerTourService.validate_user_branch_access(current_user, visit.branch_oid)

        # Resolve tour name and code
        tour_name = None
        tour_code = None
        if visit.tour_snapshot_json and isinstance(visit.tour_snapshot_json, dict):
            tour_name = visit.tour_snapshot_json.get("tour_name")
            tour_code = visit.tour_snapshot_json.get("tour_code")
        if not tour_name and visit.tour_oid:
            t_row = db.execute(
                text("SELECT tour_name, tour_code FROM FIELD_OFFICER_TOURS WHERE oid = :oid LIMIT 1"),
                {"oid": visit.tour_oid}
            ).mappings().first()
            if t_row:
                tour_name = t_row.get("tour_name")
                tour_code = t_row.get("tour_code")

        # Resolve site name
        site_name = None
        if visit.site_oid:
            s_row = db.execute(
                text("SELECT name FROM SITE WHERE oid = :oid LIMIT 1"),
                {"oid": visit.site_oid}
            ).mappings().first()
            if s_row:
                site_name = s_row.get("name")
        elif visit.custom_visit_oid:
            nc_row = db.execute(
                text("SELECT site_name FROM FIELD_OFFICER_NEW_CLIENT_VISITS WHERE oid = :oid LIMIT 1"),
                {"oid": visit.custom_visit_oid}
            ).mappings().first()
            if nc_row:
                site_name = nc_row.get("site_name")

        # Resolve officer name and code
        officer_name = None
        officer_emp_code = None
        if visit.officer_oid:
            e_row = db.execute(
                text("SELECT name, emp_code FROM EMPLOYEE WHERE oid = :oid LIMIT 1"),
                {"oid": visit.officer_oid}
            ).mappings().first()
            if e_row:
                officer_name = e_row.get("name")
                officer_emp_code = e_row.get("emp_code")

        cp_visits = FieldOfficerTourRepository.get_checkpoint_visits_for_tour(db, tour_visit_oid)
        responses = FieldOfficerTourRepository.get_responses_for_tour(db, tour_visit_oid)
        failed_count = sum(1 for r in responses if r.is_failed)
        critical_count = sum(1 for r in responses if r.is_failed and getattr(r, "is_critical_snapshot", False))

        return {
            "visit": {
                "oid": visit.oid,
                "visit_uid": visit.visit_uid,
                "tour_oid": visit.tour_oid,
                "tour_name": tour_name or f"Tour #{visit.tour_oid}",
                "tour_code": tour_code,
                "branch_oid": visit.branch_oid,
                "site_oid": visit.site_oid,
                "site_name": site_name or (f"Site #{visit.site_oid}" if visit.site_oid else "Site Visit"),
                "custom_visit_oid": visit.custom_visit_oid,
                "officer_oid": visit.officer_oid,
                "officer_name": officer_name or f"Officer #{visit.officer_oid}",
                "officer_emp_code": officer_emp_code,
                "session_oid": visit.session_oid,
                "status": visit.status,
                "started_at": visit.started_at.isoformat() if visit.started_at else None,
                "completed_at": visit.completed_at.isoformat() if visit.completed_at else None,
                "total_checkpoints_count": visit.total_checkpoints_count,
                "verified_checkpoints_count": visit.verified_checkpoints_count,
                "failed_responses_count": failed_count,
                "critical_failures_count": critical_count,
                "start_latitude": float(visit.start_latitude) if visit.start_latitude is not None else None,
                "start_longitude": float(visit.start_longitude) if visit.start_longitude is not None else None,
                "completion_latitude": float(visit.completion_latitude) if visit.completion_latitude is not None else None,
                "completion_longitude": float(visit.completion_longitude) if visit.completion_longitude is not None else None,
                "summary_notes": visit.summary_notes,
            },
            "blueprint_snapshot": visit.tour_snapshot_json,
            "checkpoint_visits": [
                {
                    "oid": cpv.oid,
                    "checkpoint_oid": cpv.checkpoint_oid,
                    "checkpoint_name": cpv.checkpoint_name_snapshot,
                    "sequence_order": cpv.sequence_order_snapshot,
                    "is_mandatory": cpv.is_mandatory_snapshot,
                    "verification_mode": cpv.verification_mode_snapshot,
                    "verification_status": cpv.verification_status,
                    "verified_at": (cpv.server_verified_at or cpv.client_verified_at).isoformat() if (cpv.server_verified_at or cpv.client_verified_at) else None,
                    "server_verified_at": cpv.server_verified_at.isoformat() if cpv.server_verified_at else None,
                    "client_verified_at": cpv.client_verified_at.isoformat() if cpv.client_verified_at else None,
                    "attempt_count": cpv.attempt_count,
                    "latitude": float(cpv.submitted_latitude) if cpv.submitted_latitude is not None else None,
                    "longitude": float(cpv.submitted_longitude) if cpv.submitted_longitude is not None else None,
                    "accuracy_meters": cpv.gps_accuracy_meters,
                    "calculated_distance_meters": cpv.calculated_distance_meters,
                    "qr_code_scanned": cpv.qr_code_scanned,
                    "failure_reason": cpv.failure_reason,
                    "attempts_history": cpv.attempts_history_json,
                }
                for cpv in cp_visits
            ],
            "responses": [
                {
                    "oid": r.oid,
                    "checkpoint_oid": r.checkpoint_oid,
                    "question_oid": r.question_oid,
                    "question_text": r.question_text_snapshot,
                    "response_type": r.response_type_snapshot,
                    "is_mandatory": r.is_mandatory_snapshot,
                    "is_critical": r.is_critical_snapshot,
                    "response_text": r.response_text,
                    "rating_value": r.rating_value,
                    "selected_options": r.selected_options_json,
                    "photos": r.photos_json or [],
                    "photo_count": len(r.photos_json) if isinstance(r.photos_json, list) else 0,
                    "notes": r.notes,
                    "is_failed": r.is_failed,
                    "failure_flag_override": getattr(r, "failure_flag_override", False),
                    "server_revision": r.server_revision,
                    "submitted_at": r.submitted_at.isoformat() if r.submitted_at else None,
                }
                for r in responses
            ]
        }

    # =========================================================================
    # 9. OUTBOX WORKER & INBOX ENGINE
    # =========================================================================

    @staticmethod
    def claim_outbox_notifications(
        db: Session,
        req: ClaimOutboxRequest
    ) -> List[Dict[str, Any]]:
        """Worker claims pending/expired outbox alerts with unique fencing token."""
        claimed = FieldOfficerTourRepository.claim_outbox_notifications(
            db=db,
            worker_id=req.worker_id,
            limit=req.limit,
            lease_seconds=req.lease_seconds
        )
        db.commit()
        return [
            {
                "oid": c.oid,
                "event_type": c.event_type,
                "idempotency_key": c.idempotency_key,
                "recipient_user_account_oid": c.recipient_user_account_oid,
                "notification_channel": c.notification_channel,
                "payload": c.payload_json,
                "worker_id": c.worker_id,
                "claim_token": c.claim_token,
                "lease_expires_at": c.lease_expires_at.isoformat() if c.lease_expires_at else None,
                "retry_count": c.retry_count,
            }
            for c in claimed
        ]

    @staticmethod
    def acknowledge_notification(
        db: Session,
        outbox_oid: int,
        req: AcknowledgeNotificationRequest
    ) -> Dict[str, Any]:
        """Acknowledge worker processing, enforcing lease and fencing token."""
        success = FieldOfficerTourRepository.acknowledge_outbox_notification(
            db=db,
            outbox_oid=outbox_oid,
            claim_token=req.claim_token,
            status=req.status,
            last_error=req.last_error
        )
        if not success:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Fencing token or lease validation failed for notification {outbox_oid}."
            )
        db.commit()
        return {"status": "SUCCESS", "outbox_oid": outbox_oid, "acknowledged_as": req.status}

    @staticmethod
    def get_user_inbox(
        db: Session,
        current_user: UserContext,
        limit: int = 50,
        unread_only: bool = False
    ) -> List[Dict[str, Any]]:
        """Retrieve dashboard alerts for the current user."""
        alerts = FieldOfficerTourRepository.get_user_inbox(
            db=db,
            user_account_oid=current_user.user_account_oid,
            limit=limit,
            unread_only=unread_only
        )
        return [
            {
                "oid": a.oid,
                "event_type": a.event_type,
                "payload": a.payload_json,
                "is_read": a.is_read,
                "created_at": a.created_at.isoformat() if a.created_at else None,
                "read_at": a.read_at.isoformat() if a.read_at else None,
            }
            for a in alerts
        ]

    @staticmethod
    def mark_notification_as_read(
        db: Session,
        current_user: UserContext,
        outbox_oid: int
    ) -> Dict[str, Any]:
        """Mark a dashboard alert as read."""
        success = FieldOfficerTourRepository.mark_notification_read(
            db=db,
            user_account_oid=current_user.user_account_oid,
            outbox_oid=outbox_oid
        )
        if not success:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Notification {outbox_oid} not found or not addressed to user {current_user.user_account_oid}."
            )
        db.commit()
        return {"status": "SUCCESS", "outbox_oid": outbox_oid, "is_read": True}


    @staticmethod
    def get_checkpoints_library(
        db: Session,
        current_user: UserContext,
        branch_oid: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        """Retrieve all existing registered checkpoints across tours and master site patrol checkpoints."""
        from sqlalchemy import text
        from app.utils.branch_scoping import expand_pune_branch_oids
        import json

        if branch_oid is not None:
            FieldOfficerTourService.validate_user_branch_access(current_user, branch_oid)
            target_branches = expand_pune_branch_oids(branch_oid) or [branch_oid]
        else:
            if current_user.is_admin():
                target_branches = [b.oid for b in db.query(Branch.oid).all()]
            else:
                target_branches = current_user.get_authorized_branch_oids() or []

        if not target_branches:
            return []

        # 1. Fetch tour-defined checkpoints with tour details
        t_query = text("""
            SELECT 
                c.oid,
                c.tour_oid,
                c.checkpoint_name,
                c.description,
                c.sequence_order,
                c.is_mandatory,
                c.verification_mode,
                c.target_latitude,
                c.target_longitude,
                c.geofence_radius_meters,
                c.qr_code_value,
                t.tour_name,
                t.tour_code,
                t.branch_oid
            FROM FIELD_OFFICER_TOUR_CHECKPOINTS c
            JOIN FIELD_OFFICER_TOURS t ON t.oid = c.tour_oid
            WHERE c.is_active = 1 
              AND c.deleted_at IS NULL 
              AND t.deleted_at IS NULL
              AND t.branch_oid IN :b_oids
            ORDER BY c.checkpoint_name ASC, c.oid ASC
        """)
        cp_rows = db.execute(t_query, {"b_oids": tuple(target_branches)}).mappings().fetchall()

        # 2. Fetch master patrol checkpoints registered at sites
        p_query = text("""
            SELECT 
                pc.oid,
                pc.site_id,
                s.name as site_name,
                s.BRANCH as branch_oid,
                pc.name as checkpoint_name,
                pc.qr_code as qr_code_value,
                pc.latitude as target_latitude,
                pc.longitude as target_longitude,
                pc.radius as geofence_radius_meters
            FROM PATROL_CHECKPOINTS pc
            JOIN SITE s ON s.oid = pc.site_id
            WHERE s.BRANCH IN :b_oids
            ORDER BY s.name ASC, pc.name ASC
        """)
        patrol_rows = db.execute(p_query, {"b_oids": tuple(target_branches)}).mappings().fetchall()

        # 3. Fetch questions attached to tour checkpoints
        q_query = text("""
            SELECT 
                q.oid,
                q.checkpoint_oid,
                q.question_text,
                q.response_type,
                q.options_json,
                q.is_mandatory,
                q.is_critical,
                q.failure_values_json,
                q.photo_required,
                q.min_photos,
                q.max_photos,
                q.comment_required_on_failure,
                q.sequence_order
            FROM FIELD_OFFICER_TOUR_QUESTIONS q
            WHERE q.is_active = 1 AND q.deleted_at IS NULL
            ORDER BY q.sequence_order ASC, q.oid ASC
        """)
        q_rows = db.execute(q_query).mappings().fetchall()

        questions_by_cp: Dict[int, List[Dict[str, Any]]] = {}
        for qr in q_rows:
            cp_id = qr["checkpoint_oid"]
            if cp_id not in questions_by_cp:
                questions_by_cp[cp_id] = []
            
            opts = qr["options_json"]
            if opts and isinstance(opts, str):
                try:
                    opts = json.loads(opts)
                except Exception:
                    pass
            fail_vals = qr["failure_values_json"]
            if fail_vals and isinstance(fail_vals, str):
                try:
                    fail_vals = json.loads(fail_vals)
                except Exception:
                    pass

            questions_by_cp[cp_id].append({
                "oid": qr["oid"],
                "question_text": qr["question_text"],
                "response_type": qr["response_type"],
                "options_json": opts,
                "is_mandatory": bool(qr["is_mandatory"]),
                "is_critical": bool(qr["is_critical"]),
                "failure_values_json": fail_vals,
                "photo_required": bool(qr["photo_required"]),
                "min_photos": qr["min_photos"] or 0,
                "max_photos": qr["max_photos"] or 3,
                "comment_required_on_failure": bool(qr["comment_required_on_failure"]),
                "sequence_order": qr["sequence_order"],
            })

        results = []
        seen_identifiers = set()

        # Prioritize tour checkpoints (already have questions attached)
        for cp in cp_rows:
            cp_id = cp["oid"]
            c_name = (cp["checkpoint_name"] or "").strip()
            qr_val = (cp["qr_code_value"] or "").strip()
            seen_identifiers.add((c_name.lower(), qr_val.lower()))

            results.append({
                "oid": cp_id,
                "tour_oid": cp["tour_oid"],
                "tour_name": cp["tour_name"],
                "tour_code": cp["tour_code"],
                "site_id": None,
                "site_name": None,
                "branch_oid": cp["branch_oid"],
                "checkpoint_name": c_name,
                "description": cp["description"],
                "verification_mode": cp["verification_mode"] or "GPS_AND_QR",
                "target_latitude": float(cp["target_latitude"]) if cp["target_latitude"] is not None else None,
                "target_longitude": float(cp["target_longitude"]) if cp["target_longitude"] is not None else None,
                "geofence_radius_meters": cp["geofence_radius_meters"] or 30,
                "qr_code_value": qr_val,
                "is_mandatory": bool(cp["is_mandatory"]),
                "questions": questions_by_cp.get(cp_id, []),
                "questions_count": len(questions_by_cp.get(cp_id, [])),
                "source": "tour"
            })

        # Add site patrol checkpoints
        for pc in patrol_rows:
            c_name = (pc["checkpoint_name"] or "").strip()
            qr_val = (pc["qr_code_value"] or "").strip()
            if (c_name.lower(), qr_val.lower()) in seen_identifiers:
                continue
            seen_identifiers.add((c_name.lower(), qr_val.lower()))

            v_mode = "GPS_AND_QR"
            if pc["target_latitude"] and qr_val:
                v_mode = "GPS_AND_QR"
            elif qr_val:
                v_mode = "QR_ONLY"
            elif pc["target_latitude"]:
                v_mode = "GPS_ONLY"

            results.append({
                "oid": f"site-cp-{pc['oid']}",
                "tour_oid": None,
                "tour_name": pc["site_name"],
                "tour_code": None,
                "site_id": pc["site_id"],
                "site_name": pc["site_name"],
                "branch_oid": pc["branch_oid"],
                "checkpoint_name": c_name,
                "description": f"Master site checkpoint at {pc['site_name']}",
                "verification_mode": v_mode,
                "target_latitude": float(pc["target_latitude"]) if pc["target_latitude"] is not None else None,
                "target_longitude": float(pc["target_longitude"]) if pc["target_longitude"] is not None else None,
                "geofence_radius_meters": pc["geofence_radius_meters"] or 30,
                "qr_code_value": qr_val,
                "is_mandatory": True,
                "questions": [],
                "questions_count": 0,
                "source": "site"
            })

        return results


    @staticmethod
    def get_patrol_questions(db: Session, current_user: UserContext) -> List[Dict[str, Any]]:
        """Retrieve master patrol questions from PATROL_QUESTIONS with real usage metrics."""
        from app.models.patrol_question import PatrolQuestion
        from sqlalchemy import text
        import json

        # 1. Fetch all questions from PATROL_QUESTIONS
        questions = db.query(PatrolQuestion).order_by(PatrolQuestion.oid.asc()).all()

        # 2. Compute usage count across legacy PATROL_CHECKLIST_QUESTION_LINKS and dynamic FIELD_OFFICER_TOUR_QUESTIONS
        usage_counts = {}
        try:
            links = db.execute(text("SELECT question_id, COUNT(*) FROM PATROL_CHECKLIST_QUESTION_LINKS GROUP BY question_id")).fetchall()
            for row in links:
                usage_counts[row[0]] = row[1]
        except Exception as e:
            logger.warning(f"Failed to query PATROL_CHECKLIST_QUESTION_LINKS usage: {e}")

        dynamic_counts = {}
        try:
            dyn_rows = db.execute(text("SELECT LOWER(TRIM(question_text)), COUNT(*) FROM FIELD_OFFICER_TOUR_QUESTIONS WHERE is_active = 1 GROUP BY LOWER(TRIM(question_text))")).fetchall()
            for r in dyn_rows:
                if r[0]:
                    dynamic_counts[r[0]] = r[1]
        except Exception as e:
            logger.warning(f"Failed to query FIELD_OFFICER_TOUR_QUESTIONS usage: {e}")

        res = []
        for q in questions:
            raw_type = (q.response_type or "yes_no").strip().upper()
            if raw_type in ["YES_NO", "YES-NO", "YES/NO"]:
                norm_type = "YES_NO"
            elif "SATISFACTORY" in raw_type or raw_type == "PASS_FAIL":
                norm_type = "SATISFACTORY_UNSATISFACTORY"
            elif raw_type == "RATING":
                norm_type = "RATING"
            elif raw_type == "TEXT":
                norm_type = "TEXT"
            elif "CHOICE" in raw_type:
                norm_type = "MULTIPLE_CHOICE"
            else:
                norm_type = "YES_NO"

            parsed_options = None
            if q.options:
                try:
                    parsed_options = json.loads(q.options) if isinstance(q.options, str) else q.options
                except Exception:
                    parsed_options = [o.strip() for o in q.options.split(",") if o.strip()]

            q_text_clean = (q.text or "").strip().lower()
            u_count = usage_counts.get(q.oid, 0) + dynamic_counts.get(q_text_clean, 0)

            res.append({
                "oid": q.oid,
                "text": q.text or "",
                "response_type": norm_type,
                "industry": q.industry or "General Facility",
                "category": q.category or "General",
                "options": parsed_options if parsed_options else None,
                "usage_count": u_count,
            })

        return res

    @staticmethod
    def create_patrol_question(
        db: Session,
        current_user: UserContext,
        req: Any
    ) -> Dict[str, Any]:
        """Create a new master patrol question in PATROL_QUESTIONS."""
        ensure_manager_or_admin(current_user, action="create master patrol questions")
        from app.models.patrol_question import PatrolQuestion
        import json

        opts_str = None
        if req.options:
            if isinstance(req.options, (list, dict)):
                opts_str = json.dumps(req.options)
            else:
                opts_str = str(req.options)

        r_type = (req.response_type or "yes_no").lower()
        if r_type == "yes_no":
            r_type = "yes_no"
        elif "satisfactory" in r_type:
            r_type = "satisfactory_unsatisfactory"

        new_q = PatrolQuestion(
            text=req.text.strip(),
            response_type=r_type,
            industry=req.industry.strip() if req.industry else "General Facility",
            category=req.category.strip() if req.category else "General",
            options=opts_str
        )
        db.add(new_q)
        db.commit()
        db.refresh(new_q)

        return {
            "oid": new_q.oid,
            "text": new_q.text,
            "response_type": req.response_type.upper(),
            "industry": new_q.industry,
            "category": new_q.category,
            "options": req.options,
            "usage_count": 0
        }

    @staticmethod
    def update_patrol_question(
        db: Session,
        current_user: UserContext,
        question_oid: int,
        req: Any
    ) -> Dict[str, Any]:
        """Update an existing master patrol question in PATROL_QUESTIONS."""
        ensure_manager_or_admin(current_user, action="update master patrol questions")
        from app.models.patrol_question import PatrolQuestion
        import json

        q = db.query(PatrolQuestion).filter(PatrolQuestion.oid == question_oid).first()
        if not q:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Patrol question {question_oid} not found.")

        if req.text is not None:
            q.text = req.text.strip()
        if req.response_type is not None:
            q.response_type = req.response_type.lower()
        if req.industry is not None:
            q.industry = req.industry.strip()
        if req.category is not None:
            q.category = req.category.strip()
        if req.options is not None:
            if isinstance(req.options, (list, dict)):
                q.options = json.dumps(req.options)
            else:
                q.options = str(req.options)

        db.commit()
        db.refresh(q)

        return {
            "oid": q.oid,
            "text": q.text,
            "response_type": (q.response_type or "yes_no").upper(),
            "industry": q.industry,
            "category": q.category,
            "options": q.options,
            "usage_count": 0
        }

    @staticmethod
    def delete_patrol_question(
        db: Session,
        current_user: UserContext,
        question_oid: int
    ) -> Dict[str, Any]:
        """Delete a master patrol question from PATROL_QUESTIONS if unlinked."""
        ensure_manager_or_admin(current_user, action="delete master patrol questions")
        from app.models.patrol_question import PatrolQuestion
        from sqlalchemy import text

        q = db.query(PatrolQuestion).filter(PatrolQuestion.oid == question_oid).first()
        if not q:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Patrol question {question_oid} not found.")

        try:
            link_count = db.execute(text("SELECT COUNT(*) FROM PATROL_CHECKLIST_QUESTION_LINKS WHERE question_id = :qid"), {"qid": question_oid}).scalar()
            if link_count and link_count > 0:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Cannot delete question {question_oid}: it is currently linked to {link_count} active checklist(s).")
        except HTTPException:
            raise
        except Exception as e:
            logger.warning(f"Could not verify link count: {e}")

        db.delete(q)
        db.commit()
        return {"status": "SUCCESS", "deleted_oid": question_oid}

