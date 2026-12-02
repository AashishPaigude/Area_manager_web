import io
import json
from pathlib import Path
import re
from typing import List, Optional, Dict, Any
from datetime import datetime
import zipfile
from fastapi import APIRouter, Depends, Query, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import text, bindparam

from app.config.settings import settings
from app.core.security import normalize_upload_relative_path, sign_upload_list, sign_upload_url
from app.dependencies.database import get_db
from app.dependencies.auth import (
    authorize_tour_visit_media_access,
    authorize_upload_path_access,
    get_current_user_context,
)
from app.schemas.user_context import UserContext
from app.services.field_officer_tour_service import FieldOfficerTourService
from app.core.logging import logger

router = APIRouter(tags=["Patrol Tour Reports"])



def resolve_master_tour_checkpoints(db: Session, tour_oid: Optional[int], blueprint: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Resolve master tour checkpoints strictly ordered by sequence_order."""
    cps = []
    if blueprint and isinstance(blueprint, dict) and blueprint.get("checkpoints"):
        cps = list(blueprint.get("checkpoints", []))

    if not cps and tour_oid:
        sql = text("""
            SELECT 
                oid,
                tour_oid,
                checkpoint_name,
                sequence_order,
                is_mandatory,
                verification_mode,
                target_latitude,
                target_longitude,
                geofence_radius_meters,
                qr_code_value
            FROM FIELD_OFFICER_TOUR_CHECKPOINTS
            WHERE tour_oid = :t_oid AND is_active = 1
            ORDER BY sequence_order ASC, oid ASC
        """)
        rows = db.execute(sql, {"t_oid": tour_oid}).mappings().all()
        for r in rows:
            cps.append({
                "oid": r["oid"],
                "tour_oid": r["tour_oid"],
                "checkpoint_name": r["checkpoint_name"],
                "sequence_order": r["sequence_order"],
                "is_mandatory": bool(r["is_mandatory"]),
                "verification_mode": r["verification_mode"],
                "target_latitude": float(r["target_latitude"]) if r["target_latitude"] is not None else None,
                "target_longitude": float(r["target_longitude"]) if r["target_longitude"] is not None else None,
            })

    cps.sort(key=lambda x: (x.get("sequence_order") or 0, x.get("oid") or 0))
    return cps

@router.get("/patrol/tours")
@router.get("/api/v1/patrol/tours")
def get_patrol_tours(
    site_id: Optional[int] = Query(None),
    limit: int = Query(100),
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db)
) -> List[Dict[str, Any]]:
    """Return a list of completed patrol tours ordered newest first, strictly branch-scoped."""
    scoped_branches = current_user.resolve_scoped_branch_oids(None)
    if scoped_branches is not None and len(scoped_branches) == 0:
        return []

    where_clauses = ["UPPER(v.status) IN ('COMPLETED', 'PARTIALLY_COMPLETED', 'PARTIAL')"]
    params: Dict[str, Any] = {"limit": limit}

    if scoped_branches is not None:
        where_clauses.append("v.branch_oid IN :branch_oids")
        params["branch_oids"] = [int(b) for b in scoped_branches]

    if site_id:
        where_clauses.append("v.site_oid = :site_id")
        params["site_id"] = site_id

    sql = text(f"""
        SELECT 
            v.oid AS shift_id,
            COALESCE(t.tour_name, CONCAT('Tour #', v.tour_oid)) AS tour_name,
            COALESCE(t.tour_code, '') AS tour_code,
            COALESCE(e.name, ptr.officer, CONCAT('Officer #', v.officer_oid)) AS guard_name,
            COALESCE(e.emp_code, 'N/A') AS guard_emp_code,
            COALESCE(d.name, 'Field Officer') AS guard_role,
            COALESCE(comp.name, b.name, 'UNIQUE DELTA FORCE SECURITY PVT. LTD.') AS company_name,
            COALESCE(comp.short_name, 'UDF') AS company_short_name,
            COALESCE(s.name, ptr.unit, ncv.site_name, 'Unknown Site') AS site_name,
            COALESCE(c.name, 'Unique Delta Force Pvt. Ltd.') AS client_name,
            v.site_oid,
            v.started_at,
            v.completed_at,
            COALESCE(
                NULLIF(v.total_checkpoints_count, 0),
                (SELECT COUNT(*) FROM FIELD_OFFICER_TOUR_CHECKPOINTS cp WHERE cp.tour_oid = v.tour_oid AND cp.is_active = 1),
                0
            ) AS total_checkpoints,
            v.verified_checkpoints_count AS scan_count,
            v.status,
            COALESCE(ptr.overall_remarks, v.summary_notes) AS summary_notes,
            ptr.report_id AS db_report_id
        FROM FIELD_OFFICER_TOUR_VISITS v
        LEFT JOIN FIELD_OFFICER_TOURS t ON v.tour_oid = t.oid
        LEFT JOIN SITE s ON v.site_oid = s.oid
        LEFT JOIN CLIENTT c ON s.CLIENTT = c.oid
        LEFT JOIN FIELD_OFFICER_NEW_CLIENT_VISITS ncv ON v.custom_visit_oid = ncv.oid
        LEFT JOIN EMPLOYEE e ON v.officer_oid = e.oid
        LEFT JOIN DESIGNATION d ON e.DESIGNATION = d.oid
        LEFT JOIN BRANCH b ON v.branch_oid = b.oid
        LEFT JOIN COMPANY comp ON b.COMPANY = comp.oid
        LEFT JOIN FIELD_OFFICER_PATROL_TOUR_REPORTS ptr ON v.oid = ptr.tour_visit_oid
        WHERE {' AND '.join(where_clauses)}
        ORDER BY v.started_at DESC
        LIMIT :limit
    """)
    if scoped_branches is not None:
        sql = sql.bindparams(bindparam("branch_oids", expanding=True))

    rows = db.execute(sql, params).mappings().all()
    results = []

    for r in rows:
        duration_mins = None
        if r["started_at"] and r["completed_at"]:
            duration_mins = max(1, int((r["completed_at"] - r["started_at"]).total_seconds() / 60))

        # Check for incident / failed response count
        fail_sql = text("""
            SELECT COUNT(*) FROM FIELD_OFFICER_TOUR_RESPONSES 
            WHERE tour_visit_oid = :visit_oid AND is_failed = 1
        """)
        inc_count = db.execute(fail_sql, {"visit_oid": r["shift_id"]}).scalar() or 0

        guard_name = r["guard_name"]
        guard_code = r["guard_emp_code"]

        total_cp = r["total_checkpoints"] or 0
        scan_cnt = r["scan_count"] or 0
        missed_cnt = max(0, total_cp - scan_cnt)

        results.append({
            "shift_id": r["shift_id"],
            "tour_name": r["tour_name"],
            "tour_code": r["tour_code"],
            "summary_notes": r["summary_notes"],
            "report_id": (r["db_report_id"] or "").replace("-PTR-", "-TR-").replace("/PR/", "/TR/"),
            "guard_name": guard_name,
            "guard_emp_code": guard_code,
            "guard_role": r["guard_role"],
            "company_name": r["company_name"],
            "company_short_name": r["company_short_name"],
            "site_name": r["site_name"],
            "client_name": r["client_name"],
            "start_time": r["started_at"].isoformat() if r["started_at"] else None,
            "end_time": r["completed_at"].isoformat() if r["completed_at"] else None,
            "duration_mins": duration_mins,
            "scan_count": scan_cnt,
            "total_checkpoints": total_cp,
            "missed_count": missed_cnt,
            "incident_count": inc_count,
            "status": (r["status"] or "COMPLETED").upper(),
            "started_by_name": guard_name,
            "started_by_code": guard_code,
            "ended_by_name": guard_name,
            "ended_by_code": guard_code,
        })

    return results


@router.get("/assessments/sites")
@router.get("/api/v1/assessments/sites")
def get_assessment_sites(
    company_id: Optional[int] = Query(None),
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db)
) -> List[Dict[str, Any]]:
    """Return active sites for the site selector dropdown, strictly branch-scoped."""
    scoped_branches = current_user.resolve_scoped_branch_oids(None)
    if scoped_branches is not None and len(scoped_branches) == 0:
        return []

    if scoped_branches is not None:
        sql = text("""
            SELECT 
                s.oid AS id,
                s.name,
                COALESCE(c.name, 'Unique Delta Force') AS client_name
            FROM SITE s
            LEFT JOIN CLIENTT c ON s.CLIENTT = c.oid
            WHERE s.BRANCH IN :branch_oids
            ORDER BY s.name ASC
        """).bindparams(bindparam("branch_oids", expanding=True))
        rows = db.execute(sql, {"branch_oids": [int(b) for b in scoped_branches]}).mappings().all()
    else:
        sql = text("""
            SELECT 
                s.oid AS id,
                s.name,
                COALESCE(c.name, 'Unique Delta Force') AS client_name
            FROM SITE s
            LEFT JOIN CLIENTT c ON s.CLIENTT = c.oid
            ORDER BY s.name ASC
        """)
        rows = db.execute(sql).mappings().all()

    return [
        {
            "id": r["id"],
            "name": r["name"],
            "client_name": r["client_name"]
        }
        for r in rows
    ]


@router.get("/patrol/tours/{shift_id}")
@router.get("/api/v1/patrol/tours/{shift_id}")
def get_patrol_tour_detail(
    shift_id: int,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Return checkpoint scans, checklist answers, remarks, and photos for a specific tour."""
    report = FieldOfficerTourService.get_execution_report_details(db, current_user, shift_id)

    visit = report.get("visit", {})
    cp_visits = report.get("checkpoint_visits", [])
    responses = report.get("responses", [])

    started_at_str = visit.get("started_at")
    completed_at_str = visit.get("completed_at")

    duration_mins = None
    if started_at_str and completed_at_str:
        try:
            st = datetime.fromisoformat(started_at_str)
            en = datetime.fromisoformat(completed_at_str)
            duration_mins = max(1, int((en - st).total_seconds() / 60))
        except Exception:
            duration_mins = 1

    # Map responses by checkpoint_oid
    resps_by_cp: Dict[int, List[Dict[str, Any]]] = {}
    for r in responses:
        cp_oid = r.get("checkpoint_oid")
        if cp_oid not in resps_by_cp:
            resps_by_cp[cp_oid] = []
        resps_by_cp[cp_oid].append(r)

    # Fetch dedicated report record from FIELD_OFFICER_PATROL_TOUR_REPORTS
    ptr_row = db.execute(
        text("SELECT * FROM FIELD_OFFICER_PATROL_TOUR_REPORTS WHERE tour_visit_oid = :vid LIMIT 1"),
        {"vid": shift_id}
    ).mappings().first()

    master_checkpoints = resolve_master_tour_checkpoints(db, visit.get("tour_oid"), report.get("blueprint_snapshot"))

    # Index execution checkpoint visits by checkpoint_oid
    visits_by_cp_oid: Dict[int, Dict[str, Any]] = {}
    for cp in cp_visits:
        cp_oid = cp.get("checkpoint_oid")
        if cp_oid:
            visits_by_cp_oid[cp_oid] = cp

    # Build checkpoints list strictly adhering to master sequence
    formatted_checkpoints = []

    if master_checkpoints:
        for idx, m_cp in enumerate(master_checkpoints, 1):
            cp_oid = m_cp.get("oid") or m_cp.get("checkpoint_oid")
            v_cp = visits_by_cp_oid.get(cp_oid)
            is_scanned = bool(v_cp and v_cp.get("verification_status") == "VERIFIED")

            matching_resps = resps_by_cp.get(cp_oid, [])
            answers = []
            for mr in matching_resps:
                photos = mr.get("photos") or []
                if isinstance(photos, str):
                    try:
                        photos = json.loads(photos)
                    except Exception:
                        photos = [photos] if photos else []

                answers.append({
                    "question": mr.get("question_text") or "General Verification",
                    "response": mr.get("response_text") or ("Yes" if not mr.get("is_failed") else "No"),
                    "comment": mr.get("notes") or None,
                    "requires_photo": len(photos) > 0,
                    "photo_urls": sign_upload_list(photos, current_user),
                })

            if is_scanned and v_cp:
                lat = v_cp.get("latitude")
                lng = v_cp.get("longitude")
                if lat is not None and lng is not None:
                    coord_str = f"{lat:.6f}, {lng:.6f}"
                elif ptr_row and ptr_row.get("gps"):
                    coord_str = ptr_row.get("gps")
                else:
                    coord_str = "-"
                scan_time = v_cp.get("verified_at")
                gps_status = "MATCHED"
                scanned_by_name = visit.get("officer_name")
                scanned_by_code = visit.get("officer_emp_code")
            else:
                coord_str = "-"
                scan_time = None
                gps_status = "MISSED"
                scanned_by_name = None
                scanned_by_code = None

            formatted_checkpoints.append({
                "seq": m_cp.get("sequence_order") or idx,
                "id": cp_oid or idx,
                "name": m_cp.get("checkpoint_name") or f"Checkpoint #{idx}",
                "scanned": is_scanned,
                "scan_time": scan_time,
                "coordinates": coord_str,
                "gps_status": gps_status,
                "checklist": {
                    "title": f"{m_cp.get('checkpoint_name') or 'Checkpoint'} Checklist",
                    "completed": len(answers) > 0,
                    "answers": answers
                },
                "scanned_by_name": scanned_by_name,
                "scanned_by_code": scanned_by_code
            })
    else:
        for idx, cp in enumerate(cp_visits, 1):
            cp_oid = cp.get("checkpoint_oid")
            is_scanned = (cp.get("verification_status") == "VERIFIED")
            matching_resps = resps_by_cp.get(cp_oid, [])
            answers = []
            for mr in matching_resps:
                photos = mr.get("photos") or []
                if isinstance(photos, str):
                    try:
                        photos = json.loads(photos)
                    except Exception:
                        photos = [photos] if photos else []

                answers.append({
                    "question": mr.get("question_text") or "General Verification",
                    "response": mr.get("response_text") or ("Yes" if not mr.get("is_failed") else "No"),
                    "comment": mr.get("notes") or None,
                    "requires_photo": len(photos) > 0,
                    "photo_urls": sign_upload_list(photos, current_user),
                })

            lat = cp.get("latitude")
            lng = cp.get("longitude")
            if lat is not None and lng is not None:
                coord_str = f"{lat:.6f}, {lng:.6f}"
            elif ptr_row and ptr_row.get("gps"):
                coord_str = ptr_row.get("gps")
            else:
                coord_str = "-"

            formatted_checkpoints.append({
                "seq": cp.get("sequence_order") or idx,
                "id": cp_oid or idx,
                "name": cp.get("checkpoint_name") or f"Checkpoint #{idx}",
                "scanned": is_scanned,
                "scan_time": cp.get("verified_at"),
                "coordinates": coord_str,
                "gps_status": "MATCHED" if is_scanned else "MISSED",
                "checklist": {
                    "title": f"{cp.get('checkpoint_name') or 'Checkpoint'} Checklist",
                    "completed": len(answers) > 0,
                    "answers": answers
                },
                "scanned_by_name": visit.get("officer_name") if is_scanned else None,
                "scanned_by_code": visit.get("officer_emp_code") if is_scanned else None
            })

    # Sort strictly by sequence_order, then id
    formatted_checkpoints.sort(key=lambda c: (c.get("seq") or 0, c.get("id") or 0))

    # Build incidents from failed responses
    incidents = []
    for idx, r in enumerate([resp for resp in responses if resp.get("is_failed")], 1):
        photos = r.get("photos") or []
        if isinstance(photos, str):
            try:
                photos = json.loads(photos)
            except Exception:
                photos = []
        first_photo = photos[0] if (photos and len(photos) > 0) else None

        incidents.append({
            "id": f"INC-{visit.get('oid')}-{idx:02d}",
            "reported_time": r.get("submitted_at") or started_at_str,
            "category": "Checkpoint Inspection Failure",
            "description": f"Failed checklist inspection: {r.get('question_text')}. Notes: {r.get('notes') or 'Flagged during tour execution'}",
            "risk": "HIGH" if r.get("is_critical") else "MEDIUM",
            "photo_url": sign_upload_url(first_photo, current_user) if first_photo else None,
            "video_url": None,
            "has_video": False,
            "status": "PENDING",
            "resolution_time": None
        })

    # Resolve client name
    client_name = "Unique Delta Force Pvt. Ltd."
    if visit.get("site_oid"):
        c_row = db.execute(
            text("SELECT c.name FROM SITE s JOIN CLIENTT c ON s.CLIENTT = c.oid WHERE s.oid = :s_oid LIMIT 1"),
            {"s_oid": visit.get("site_oid")}
        ).mappings().first()
        if c_row and c_row.get("name"):
            client_name = c_row.get("name")

    # Dynamically resolve assigned company
    company_name = "Unique Delta Force Security Pvt Ltd"
    company_short_name = "UDF"
    if visit.get("branch_oid"):
        comp_row = db.execute(
            text("""
                SELECT comp.name, comp.short_name 
                FROM BRANCH b 
                JOIN COMPANY comp ON b.COMPANY = comp.oid 
                WHERE b.oid = :b_oid 
                LIMIT 1
            """),
            {"b_oid": visit.get("branch_oid")}
        ).mappings().first()
        if comp_row:
            company_name = comp_row.get("name") or company_name
            company_short_name = comp_row.get("short_name") or company_short_name

    total_cp = max(len(formatted_checkpoints), visit.get("total_checkpoints_count") or 1)
    scanned_cp = sum(1 for c in formatted_checkpoints if c["scanned"])
    missed_cp = max(0, total_cp - scanned_cp)
    completion_pct = round((scanned_cp / max(total_cp, 1)) * 100)

    start_lat = visit.get("start_latitude")
    start_lng = visit.get("start_longitude")
    end_lat = visit.get("completion_latitude") or start_lat
    end_lng = visit.get("completion_longitude") or start_lng

    date_tag = datetime.utcnow().strftime("%Y%m%d")
    if started_at_str:
        try:
            date_tag = datetime.fromisoformat(started_at_str).strftime("%Y%m%d")
        except Exception:
            pass

    # Resolve dynamic report_id from FIELD_OFFICER_PATROL_TOUR_REPORTS
    db_report_id = None
    if ptr_row and ptr_row.get("report_id"):
        db_report_id = ptr_row.get("report_id").replace("-PTR-", "-TR-").replace("/PR/", "/TR/")
    final_report_id = db_report_id or f"TR-{client_name}-{visit.get('site_name') or 'Site'}/TR/{date_tag}"

    # Resolve GPS coordinates dynamically
    gps_from_table = ptr_row.get("gps") if ptr_row else None
    if start_lat and start_lng:
        start_gps_str = f"{start_lat:.6f}, {start_lng:.6f}"
    elif gps_from_table:
        start_gps_str = gps_from_table
    else:
        start_gps_str = "N/A"

    if end_lat and end_lng:
        end_gps_str = f"{end_lat:.6f}, {end_lng:.6f}"
    elif gps_from_table:
        end_gps_str = gps_from_table
    else:
        end_gps_str = start_gps_str

    # Enrich checklist answers with attached photos if available from report record
    if ptr_row and ptr_row.get("photos"):
        try:
            extra_photos = json.loads(ptr_row.get("photos")) if isinstance(ptr_row.get("photos"), str) else ptr_row.get("photos")
            if isinstance(extra_photos, list) and len(extra_photos) > 0 and len(formatted_checkpoints) > 0:
                signed_extra = sign_upload_list(extra_photos, current_user)
                for cp in formatted_checkpoints:
                    if cp.get("checklist") and cp["checklist"].get("answers"):
                        for ans in cp["checklist"]["answers"]:
                            if not ans.get("photo_urls"):
                                ans["photo_urls"] = signed_extra
                                ans["requires_photo"] = True
        except Exception:
            pass

    # Dynamically resolve officer role
    guard_role = "Field Officer"
    if visit.get("officer_oid"):
        d_row = db.execute(
            text("SELECT d.name FROM EMPLOYEE e JOIN DESIGNATION d ON e.DESIGNATION = d.oid WHERE e.oid = :e_oid LIMIT 1"),
            {"e_oid": visit.get("officer_oid")}
        ).mappings().first()
        if d_row and d_row.get("name"):
            guard_role = d_row.get("name")

    return {
        "shift_id": visit.get("oid") or shift_id,
        "tour_name": visit.get("tour_name"),
        "tour_code": visit.get("tour_code"),
        "summary_notes": (ptr_row.get("overall_remarks") if ptr_row and ptr_row.get("overall_remarks") else None) or visit.get("summary_notes"),
        "report_id": final_report_id,
        "guard_name": visit.get("officer_name") or (ptr_row.get("officer") if ptr_row else None) or "Field Officer",
        "guard_emp_code": visit.get("officer_emp_code") or "N/A",
        "guard_role": guard_role,
        "company_name": company_name,
        "company_short_name": company_short_name,
        "site_name": visit.get("site_name") or (ptr_row.get("unit") if ptr_row else None) or "N/A",
        "client_name": client_name,
        "start_time": started_at_str,
        "end_time": completed_at_str,
        "duration_mins": duration_mins,
        "start_gps": start_gps_str,
        "end_gps": end_gps_str,
        "start_latitude": start_lat,
        "start_longitude": start_lng,
        "end_latitude": end_lat,
        "end_longitude": end_lng,
        "total_checkpoints": total_cp,
        "scanned_count": scanned_cp,
        "missed_count": missed_cp,
        "completion_pct": completion_pct,
        "status": (visit.get("status") or "COMPLETED").upper(),
        "checkpoints": formatted_checkpoints,
        "incidents": incidents,
        "incident_stats": {
            "total": len(incidents),
            "high": sum(1 for i in incidents if i["risk"] == "HIGH"),
            "medium": sum(1 for i in incidents if i["risk"] == "MEDIUM"),
            "low": sum(1 for i in incidents if i["risk"] == "LOW"),
            "resolved": sum(1 for i in incidents if i["status"] == "RESOLVED"),
            "pending": sum(1 for i in incidents if i["status"] == "PENDING"),
        }
    }


@router.post("/patrol/bulk-pdf")
@router.post("/api/v1/patrol/bulk-pdf")
def export_bulk_pdf(
    payload: Dict[str, Any],
    current_user: UserContext = Depends(get_current_user_context)
):
    """Bulk PDF acknowledgement endpoint."""
    return {
        "status": "success",
        "message": f"Bulk PDF export requested for {len(payload.get('tourIds', []))} tours."
    }


class MediaZipRequest(BaseModel):
    shift_ids: List[int] = Field(..., min_length=1, max_length=100)


def _sanitize_zip_segment(raw: Optional[str], fallback: str = "Item") -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "_", str(raw or "").strip()).strip("._")
    return cleaned or fallback


def _parse_photo_entries(raw_photos: Any) -> List[str]:
    if not raw_photos:
        return []
    if isinstance(raw_photos, str):
        try:
            parsed = json.loads(raw_photos)
            return [str(p) for p in parsed if p] if isinstance(parsed, list) else ([raw_photos] if raw_photos else [])
        except Exception:
            return [raw_photos] if raw_photos else []
    if isinstance(raw_photos, list):
        return [str(p) for p in raw_photos if p]
    return []


@router.post("/patrol/media-zip")
@router.post("/api/v1/patrol/media-zip")
def download_patrol_media_zip(
    payload: MediaZipRequest,
    current_user: UserContext = Depends(get_current_user_context),
    db: Session = Depends(get_db),
):
    """Stream an authorized ZIP archive of patrol tour attachments (branch & ownership checked)."""
    base_dir = Path(settings.UPLOAD_DIR).resolve()
    is_bulk = len(payload.shift_ids) > 1
    entries: List[tuple[Path, str]] = []
    seen_arcnames: set[str] = set()
    first_site_folder = "Patrol_Media"

    for idx_sid, shift_id in enumerate(payload.shift_ids):
        authorize_tour_visit_media_access(db, current_user, shift_id)
        report = FieldOfficerTourService.get_execution_report_details(db, current_user, shift_id)
        visit = report.get("visit", {})
        responses = report.get("responses", [])
        blueprint_cps = (report.get("blueprint_snapshot") or {}).get("checkpoints") or []
        cp_names = {
            (cp.get("oid") or cp.get("checkpoint_oid")): cp.get("checkpoint_name")
            for cp in blueprint_cps
            if isinstance(cp, dict)
        }

        site_folder = _sanitize_zip_segment(visit.get("site_name"), "Site")
        if idx_sid == 0:
            first_site_folder = site_folder
        shift_folder = f"{_sanitize_zip_segment(visit.get('officer_name'), 'Officer')}_{shift_id}"

        candidate_files: List[tuple[str, str]] = []
        for resp in responses:
            cp_label = _sanitize_zip_segment(cp_names.get(resp.get("checkpoint_oid")), f"Checkpoint_{resp.get('checkpoint_oid') or 'General'}")
            for p in _parse_photo_entries(resp.get("photos")):
                candidate_files.append((cp_label, p))

        ptr_row = db.execute(
            text("SELECT photos FROM FIELD_OFFICER_PATROL_TOUR_REPORTS WHERE tour_visit_oid = :vid LIMIT 1"),
            {"vid": shift_id},
        ).mappings().first()
        if ptr_row and ptr_row.get("photos"):
            for p in _parse_photo_entries(ptr_row.get("photos")):
                if not any(existing_p == p for _, existing_p in candidate_files):
                    candidate_files.append(("Report_Attachments", p))

        for cp_folder, media_ref in candidate_files:
            rel_norm = normalize_upload_relative_path(media_ref)
            if not rel_norm or ".." in Path(rel_norm).parts:
                continue
            try:
                resolved = (base_dir / rel_norm).resolve()
            except Exception:
                continue
            if not resolved.is_relative_to(base_dir) or resolved == base_dir or not resolved.is_file():
                continue

            authorize_upload_path_access(db, current_user, resolved.relative_to(base_dir).as_posix())
            safe_filename = _sanitize_zip_segment(resolved.name, f"attachment_{len(entries) + 1}")
            arc_prefix = f"{site_folder}/{shift_folder}/{cp_folder}" if is_bulk else f"{site_folder}/{cp_folder}"
            arcname = f"{arc_prefix}/{safe_filename}"
            if arcname in seen_arcnames:
                stem = Path(safe_filename).stem
                suffix = Path(safe_filename).suffix
                arcname = f"{arc_prefix}/{stem}_{len(entries) + 1}{suffix}"
            seen_arcnames.add(arcname)
            entries.append((resolved, arcname))

    if not entries:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No downloadable media files found for the selected report(s).",
        )

    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path, arcname in entries:
            zf.write(file_path, arcname=arcname)
    zip_buffer.seek(0)

    download_name = f"Bulk_{first_site_folder}_Media.zip" if is_bulk else f"{first_site_folder}_Media.zip"
    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{download_name}"'},
    )
