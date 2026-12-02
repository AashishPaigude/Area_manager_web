from datetime import datetime
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import and_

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


class FieldOfficerTourRepository:
    """
    Dedicated repository for the Dynamic Tour & Checklist module.
    Encapsulates all database queries and transaction boundaries.
    """

    # =========================================================================
    # LOCKING & TOUR RETRIEVAL
    # =========================================================================

    @staticmethod
    def get_tour_by_oid(db: Session, tour_oid: int) -> Optional[FieldOfficerTour]:
        return db.query(FieldOfficerTour).filter(
            FieldOfficerTour.oid == tour_oid,
            FieldOfficerTour.deleted_at.is_(None)
        ).first()

    @staticmethod
    def get_tour_with_lock(db: Session, tour_oid: int) -> Optional[FieldOfficerTour]:
        """
        Acquire Level-1 exclusive row lock on the Tour master row (FOR UPDATE).
        Must be acquired before any checkpoint, question, or visit snapshot operation.
        """
        return db.query(FieldOfficerTour).filter(
            FieldOfficerTour.oid == tour_oid,
            FieldOfficerTour.deleted_at.is_(None)
        ).with_for_update().first()

    @staticmethod
    def get_active_checkpoints(db: Session, tour_oid: int, locked: bool = False) -> List[FieldOfficerTourCheckpoint]:
        """
        Retrieve active checkpoints ordered by sequence_order.
        When locked=True, executes a locking read (FOR SHARE) to force a MySQL current read,
        bypassing any older REPEATABLE READ snapshot.
        """
        query = db.query(FieldOfficerTourCheckpoint).filter(
            FieldOfficerTourCheckpoint.tour_oid == tour_oid,
            FieldOfficerTourCheckpoint.is_active == True,
            FieldOfficerTourCheckpoint.deleted_at.is_(None)
        ).order_by(FieldOfficerTourCheckpoint.sequence_order.asc())
        if locked:
            query = query.with_for_update(read=True)
        return query.all()

    @staticmethod
    def get_all_checkpoints(db: Session, tour_oid: int) -> List[FieldOfficerTourCheckpoint]:
        return db.query(FieldOfficerTourCheckpoint).filter(
            FieldOfficerTourCheckpoint.tour_oid == tour_oid,
            FieldOfficerTourCheckpoint.deleted_at.is_(None)
        ).order_by(FieldOfficerTourCheckpoint.sequence_order.asc()).all()

    @staticmethod
    def get_checkpoint_by_oid(db: Session, checkpoint_oid: int) -> Optional[FieldOfficerTourCheckpoint]:
        return db.query(FieldOfficerTourCheckpoint).filter(
            FieldOfficerTourCheckpoint.oid == checkpoint_oid,
            FieldOfficerTourCheckpoint.deleted_at.is_(None)
        ).first()

    @staticmethod
    def get_active_questions(db: Session, checkpoint_oid: int, locked: bool = False) -> List[FieldOfficerTourQuestion]:
        """
        Retrieve active questions ordered by sequence_order.
        When locked=True, executes a locking read (FOR SHARE) to force a MySQL current read,
        bypassing any older REPEATABLE READ snapshot.
        """
        query = db.query(FieldOfficerTourQuestion).filter(
            FieldOfficerTourQuestion.checkpoint_oid == checkpoint_oid,
            FieldOfficerTourQuestion.is_active == True,
            FieldOfficerTourQuestion.deleted_at.is_(None)
        ).order_by(FieldOfficerTourQuestion.sequence_order.asc())
        if locked:
            query = query.with_for_update(read=True)
        return query.all()

    @staticmethod
    def get_all_questions(db: Session, checkpoint_oid: int) -> List[FieldOfficerTourQuestion]:
        return db.query(FieldOfficerTourQuestion).filter(
            FieldOfficerTourQuestion.checkpoint_oid == checkpoint_oid,
            FieldOfficerTourQuestion.deleted_at.is_(None)
        ).order_by(FieldOfficerTourQuestion.sequence_order.asc()).all()

    @staticmethod
    def get_question_by_oid(db: Session, question_oid: int) -> Optional[FieldOfficerTourQuestion]:
        return db.query(FieldOfficerTourQuestion).filter(
            FieldOfficerTourQuestion.oid == question_oid,
            FieldOfficerTourQuestion.deleted_at.is_(None)
        ).first()

    @staticmethod
    def get_tours_by_branches(db: Session, branch_oids: List[int]) -> List[FieldOfficerTour]:
        return db.query(FieldOfficerTour).filter(
            FieldOfficerTour.branch_oid.in_(branch_oids),
            FieldOfficerTour.deleted_at.is_(None)
        ).order_by(FieldOfficerTour.tour_name.asc()).all()

    # =========================================================================
    # ASSIGNMENT RETRIEVAL
    # =========================================================================

    @staticmethod
    def get_assignment_by_oid(db: Session, assignment_oid: int) -> Optional[FieldOfficerTourAssignment]:
        return db.query(FieldOfficerTourAssignment).filter(
            FieldOfficerTourAssignment.oid == assignment_oid,
            FieldOfficerTourAssignment.deleted_at.is_(None)
        ).first()

    @staticmethod
    def get_assignments(
        db: Session,
        branch_oids: List[int],
        site_oid: Optional[int] = None,
        tour_oid: Optional[int] = None,
        status: Optional[str] = "ACTIVE"
    ) -> List[FieldOfficerTourAssignment]:
        query = db.query(FieldOfficerTourAssignment).filter(
            FieldOfficerTourAssignment.branch_oid.in_(branch_oids),
            FieldOfficerTourAssignment.deleted_at.is_(None)
        )
        if site_oid is not None:
            query = query.filter(FieldOfficerTourAssignment.site_oid == site_oid)
        if tour_oid is not None:
            query = query.filter(FieldOfficerTourAssignment.tour_oid == tour_oid)
        if status is not None:
            query = query.filter(FieldOfficerTourAssignment.status == status)
        return query.order_by(FieldOfficerTourAssignment.tour_sequence.asc()).all()

    # =========================================================================
    # VISIT & EXECUTION RETRIEVAL & UPSERT
    # =========================================================================

    @staticmethod
    def get_visit_by_oid(db: Session, visit_oid: int) -> Optional[FieldOfficerTourVisit]:
        return db.query(FieldOfficerTourVisit).filter(FieldOfficerTourVisit.oid == visit_oid).first()

    @staticmethod
    def get_visit_by_uid(db: Session, visit_uid: str) -> Optional[FieldOfficerTourVisit]:
        return db.query(FieldOfficerTourVisit).filter(FieldOfficerTourVisit.visit_uid == visit_uid).first()

    @staticmethod
    def upsert_checkpoint_verification(
        db: Session,
        tour_visit_oid: int,
        checkpoint_oid: int,
        checkpoint_snap: Dict[str, Any],
        verification_status: str,
        attempt_record: Dict[str, Any],
        latitude: Optional[float],
        longitude: Optional[float],
        accuracy: Optional[float],
        qr_scanned: Optional[str],
        failure_reason: Optional[str]
    ) -> FieldOfficerTourCheckpointVisit:
        """Upsert checkpoint visit verification record with atomic attempt append."""
        existing = db.query(FieldOfficerTourCheckpointVisit).filter(
            FieldOfficerTourCheckpointVisit.tour_visit_oid == tour_visit_oid,
            FieldOfficerTourCheckpointVisit.checkpoint_oid == checkpoint_oid
        ).first()

        now = datetime.utcnow()
        if existing:
            history = list(existing.attempts_history_json or [])
            history.append(attempt_record)
            existing.attempts_history_json = history
            existing.attempt_count = len(history)
            existing.verification_status = verification_status
            existing.submitted_latitude = latitude
            existing.submitted_longitude = longitude
            existing.gps_accuracy_meters = accuracy
            existing.calculated_distance_meters = attempt_record.get("calculated_distance")
            existing.qr_code_scanned = qr_scanned
            existing.failure_reason = failure_reason
            if verification_status == "VERIFIED":
                existing.server_verified_at = now
            db.flush()
            return existing

        history = [attempt_record]
        cp_visit = FieldOfficerTourCheckpointVisit(
            tour_visit_oid=tour_visit_oid,
            checkpoint_oid=checkpoint_oid,
            checkpoint_name_snapshot=checkpoint_snap["checkpoint_name"],
            sequence_order_snapshot=checkpoint_snap["sequence_order"],
            is_mandatory_snapshot=checkpoint_snap["is_mandatory"],
            verification_mode_snapshot=checkpoint_snap["verification_mode"],
            verification_status=verification_status,
            attempt_count=1,
            submitted_latitude=latitude,
            submitted_longitude=longitude,
            gps_accuracy_meters=accuracy,
            calculated_distance_meters=attempt_record.get("calculated_distance"),
            qr_code_scanned=qr_scanned,
            failure_reason=failure_reason,
            attempts_history_json=history,
            client_verified_at=now,
            server_verified_at=now if verification_status == "VERIFIED" else None,
        )
        db.add(cp_visit)
        db.flush()
        return cp_visit

    @staticmethod
    def upsert_response(
        db: Session,
        tour_visit_oid: int,
        checkpoint_oid: int,
        question_oid: int,
        question_snap: Dict[str, Any],
        eval_data: Dict[str, Any],
        submitted_at: datetime
    ) -> FieldOfficerTourResponse:
        """Upsert response record with server_revision increment on retry."""
        existing = db.query(FieldOfficerTourResponse).filter(
            FieldOfficerTourResponse.tour_visit_oid == tour_visit_oid,
            FieldOfficerTourResponse.checkpoint_oid == checkpoint_oid,
            FieldOfficerTourResponse.question_oid == question_oid
        ).first()

        if existing:
            existing.response_text = eval_data["response_text"]
            existing.rating_value = eval_data["rating_value"]
            existing.selected_options_json = eval_data["selected_options_json"]
            existing.is_failed = eval_data["is_failed"]
            existing.photos_json = eval_data["photos_json"]
            existing.notes = eval_data["notes"]
            existing.server_revision += 1
            existing.submitted_at = submitted_at
            db.flush()
            return existing

        resp = FieldOfficerTourResponse(
            tour_visit_oid=tour_visit_oid,
            checkpoint_oid=checkpoint_oid,
            question_oid=question_oid,
            question_text_snapshot=question_snap["question_text"],
            response_type_snapshot=question_snap["response_type"],
            is_mandatory_snapshot=question_snap["is_mandatory"],
            is_critical_snapshot=question_snap["is_critical"],
            response_text=eval_data["response_text"],
            rating_value=eval_data["rating_value"],
            selected_options_json=eval_data["selected_options_json"],
            is_failed=eval_data["is_failed"],
            photos_json=eval_data["photos_json"],
            notes=eval_data["notes"],
            server_revision=1,
            submitted_at=submitted_at,
        )
        db.add(resp)
        db.flush()
        return resp

    # =========================================================================
    # REORDERING REPOSITORIES
    # =========================================================================

    @staticmethod
    def reorder_checkpoints(db: Session, tour_oid: int, items: List[Dict[str, int]]) -> None:
        """Update sequence order for checkpoints under locked tour."""
        for item in items:
            cp = db.query(FieldOfficerTourCheckpoint).filter(
                FieldOfficerTourCheckpoint.oid == item["oid"],
                FieldOfficerTourCheckpoint.tour_oid == tour_oid,
                FieldOfficerTourCheckpoint.deleted_at.is_(None)
            ).first()
            if cp:
                cp.sequence_order = item["sequence_order"]
        db.flush()

    @staticmethod
    def reorder_questions(db: Session, checkpoint_oid: int, items: List[Dict[str, int]]) -> None:
        """Update sequence order for questions under locked checkpoint."""
        for item in items:
            q = db.query(FieldOfficerTourQuestion).filter(
                FieldOfficerTourQuestion.oid == item["oid"],
                FieldOfficerTourQuestion.checkpoint_oid == checkpoint_oid,
                FieldOfficerTourQuestion.deleted_at.is_(None)
            ).first()
            if q:
                q.sequence_order = item["sequence_order"]
        db.flush()

    # =========================================================================
    # AVAILABLE TOURS FOR SITES & CUSTOM VISITS
    # =========================================================================

    @staticmethod
    def get_assigned_tours_for_site(db: Session, site_oid: int) -> List[FieldOfficerTour]:
        """Fetch active tours assigned to a site."""
        return db.query(FieldOfficerTour).join(
            FieldOfficerTourAssignment,
            FieldOfficerTourAssignment.tour_oid == FieldOfficerTour.oid
        ).filter(
            FieldOfficerTourAssignment.site_oid == site_oid,
            FieldOfficerTourAssignment.status == "ACTIVE",
            FieldOfficerTourAssignment.deleted_at.is_(None),
            FieldOfficerTour.is_active == True,
            FieldOfficerTour.deleted_at.is_(None)
        ).order_by(FieldOfficerTourAssignment.tour_sequence.asc()).all()

    @staticmethod
    def get_ad_hoc_tours_for_branch(db: Session, branch_oid: int) -> List[FieldOfficerTour]:
        """Fetch active tours configured to allow ad-hoc execution for a branch."""
        return db.query(FieldOfficerTour).filter(
            FieldOfficerTour.branch_oid == branch_oid,
            FieldOfficerTour.allow_ad_hoc_execution == True,
            FieldOfficerTour.is_active == True,
            FieldOfficerTour.deleted_at.is_(None)
        ).order_by(FieldOfficerTour.tour_name.asc()).all()

    # =========================================================================
    # EXECUTION REPORTS & HISTORY
    # =========================================================================

    @staticmethod
    def get_checkpoint_visits_for_tour(db: Session, tour_visit_oid: int) -> List[FieldOfficerTourCheckpointVisit]:
        return db.query(FieldOfficerTourCheckpointVisit).filter(
            FieldOfficerTourCheckpointVisit.tour_visit_oid == tour_visit_oid
        ).order_by(FieldOfficerTourCheckpointVisit.sequence_order_snapshot.asc()).all()

    @staticmethod
    def get_responses_for_tour(db: Session, tour_visit_oid: int) -> List[FieldOfficerTourResponse]:
        return db.query(FieldOfficerTourResponse).filter(
            FieldOfficerTourResponse.tour_visit_oid == tour_visit_oid
        ).all()

    @staticmethod
    def list_executions(
        db: Session,
        branch_oids: List[int],
        site_oid: Optional[int] = None,
        officer_oid: Optional[int] = None,
        status: Optional[str] = None,
        from_date: Optional[datetime] = None,
        to_date: Optional[datetime] = None,
        limit: int = 50,
        offset: int = 0
    ) -> List[FieldOfficerTourVisit]:
        query = db.query(FieldOfficerTourVisit).filter(
            FieldOfficerTourVisit.branch_oid.in_(branch_oids)
        )
        if site_oid is not None:
            query = query.filter(FieldOfficerTourVisit.site_oid == site_oid)
        if officer_oid is not None:
            query = query.filter(FieldOfficerTourVisit.officer_oid == officer_oid)
        if status is not None:
            query = query.filter(FieldOfficerTourVisit.status == status)
        if from_date is not None:
            query = query.filter(FieldOfficerTourVisit.started_at >= from_date)
        if to_date is not None:
            query = query.filter(FieldOfficerTourVisit.started_at <= to_date)
        return query.order_by(FieldOfficerTourVisit.started_at.desc()).offset(offset).limit(limit).all()

    # =========================================================================
    # NOTIFICATION OUTBOX
    # =========================================================================

    @staticmethod
    def enqueue_notification(
        db: Session,
        tour_visit_oid: int,
        event_type: str,
        idempotency_key: str,
        recipient_user_account_oid: int,
        notification_channel: str,
        payload_json: Dict[str, Any]
    ) -> FieldOfficerNotificationOutbox:
        """Enqueue an alert into the transactional outbox."""
        existing = db.query(FieldOfficerNotificationOutbox).filter(
            FieldOfficerNotificationOutbox.idempotency_key == idempotency_key
        ).first()
        if existing:
            return existing

        notif = FieldOfficerNotificationOutbox(
            tour_visit_oid=tour_visit_oid,
            event_type=event_type,
            idempotency_key=idempotency_key,
            recipient_user_account_oid=recipient_user_account_oid,
            notification_channel=notification_channel,
            payload_json=payload_json,
            status="PENDING",
            is_read=False,
            created_at=datetime.utcnow()
        )
        db.add(notif)
        db.flush()
        return notif

    @staticmethod
    def claim_outbox_notifications(
        db: Session,
        worker_id: str,
        limit: int = 10,
        lease_seconds: int = 60
    ) -> List[FieldOfficerNotificationOutbox]:
        """Claim pending/expired outbox notifications under row lock with fencing token."""
        import uuid
        from datetime import timedelta
        now = datetime.utcnow()
        lease_expiry = now + timedelta(seconds=lease_seconds)

        records = db.query(FieldOfficerNotificationOutbox).filter(
            (FieldOfficerNotificationOutbox.status == "PENDING") |
            (
                (FieldOfficerNotificationOutbox.status == "PROCESSING") &
                (FieldOfficerNotificationOutbox.lease_expires_at < now)
            )
        ).order_by(FieldOfficerNotificationOutbox.created_at.asc()).limit(limit).with_for_update().all()

        claimed = []
        for r in records:
            r.status = "PROCESSING"
            r.worker_id = worker_id
            r.claim_token = str(uuid.uuid4())
            r.lease_expires_at = lease_expiry
            r.retry_count += 1
            claimed.append(r)
        db.flush()
        return claimed

    @staticmethod
    def acknowledge_outbox_notification(
        db: Session,
        outbox_oid: int,
        claim_token: str,
        status: str,
        last_error: Optional[str] = None
    ) -> bool:
        """Enforce fencing token and unexpired lease when marking SENT or FAILED."""
        now = datetime.utcnow()
        notif = db.query(FieldOfficerNotificationOutbox).filter(
            FieldOfficerNotificationOutbox.oid == outbox_oid,
            FieldOfficerNotificationOutbox.claim_token == claim_token,
            FieldOfficerNotificationOutbox.status == "PROCESSING",
            FieldOfficerNotificationOutbox.lease_expires_at >= now
        ).with_for_update().first()

        if not notif:
            return False

        notif.status = status
        if status == "SENT":
            notif.sent_at = now
        elif status == "FAILED":
            notif.last_error = last_error
        db.flush()
        return True

    @staticmethod
    def get_user_inbox(
        db: Session,
        user_account_oid: int,
        limit: int = 50,
        unread_only: bool = False
    ) -> List[FieldOfficerNotificationOutbox]:
        """Retrieve in-app dashboard alerts for an Area Manager."""
        query = db.query(FieldOfficerNotificationOutbox).filter(
            FieldOfficerNotificationOutbox.recipient_user_account_oid == user_account_oid,
            FieldOfficerNotificationOutbox.notification_channel == "DASHBOARD_ALERT"
        )
        if unread_only:
            query = query.filter(FieldOfficerNotificationOutbox.is_read == False)
        return query.order_by(FieldOfficerNotificationOutbox.created_at.desc()).limit(limit).all()

    @staticmethod
    def mark_notification_read(db: Session, user_account_oid: int, outbox_oid: int) -> bool:
        """Mark dashboard alert as read by recipient."""
        notif = db.query(FieldOfficerNotificationOutbox).filter(
            FieldOfficerNotificationOutbox.oid == outbox_oid,
            FieldOfficerNotificationOutbox.recipient_user_account_oid == user_account_oid
        ).first()
        if not notif:
            return False
        notif.is_read = True
        notif.read_at = datetime.utcnow()
        db.flush()
        return True
