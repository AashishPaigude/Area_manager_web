from datetime import datetime
from sqlalchemy import (
    Column,
    BigInteger,
    Integer,
    SmallInteger,
    String,
    Text,
    Boolean,
    Numeric,
    Float,
    DateTime,
    Enum,
    JSON,
    ForeignKey,
    ForeignKeyConstraint,
    UniqueConstraint,
    Index,
    CheckConstraint,
    Computed,
    text,
)
from sqlalchemy.dialects.mysql import TINYINT
from sqlalchemy.orm import relationship
from app.database.database import Base


class FieldOfficerTour(Base):
    """
    Tour template master definition.
    Tours are branch-specific and define high-level site inspection workflows.
    """
    __tablename__ = "FIELD_OFFICER_TOURS"

    oid = Column(BigInteger, primary_key=True, autoincrement=True)
    branch_oid = Column(BigInteger, ForeignKey("BRANCH.oid", ondelete="RESTRICT"), nullable=False)
    tour_code = Column(String(50), nullable=False)
    tour_name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    estimated_duration_minutes = Column(Integer, nullable=False, default=60, server_default=text("'60'"))
    is_mandatory = Column(Boolean, nullable=False, default=True, server_default=text("'1'"))
    allow_ad_hoc_execution = Column(Boolean, nullable=False, default=False, server_default=text("'0'"))
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("'1'"))
    created_by_employee_oid = Column(BigInteger, ForeignKey("EMPLOYEE.oid", ondelete="RESTRICT"), nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow, server_default=text("CURRENT_TIMESTAMP"))
    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        server_default=text("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP")
    )
    deleted_at = Column(DateTime, nullable=True)

    # Stored virtual generated column for soft-delete safe uniqueness
    v_branch_tour_code = Column(
        String(80),
        Computed("IF(deleted_at IS NULL, CONCAT(branch_oid, '_', tour_code), NULL)", persisted=True),
        nullable=True
    )

    # Relationships (delete-orphan removed to prevent accidental cascading deletion)
    checkpoints = relationship(
        "FieldOfficerTourCheckpoint",
        back_populates="tour",
        order_by="FieldOfficerTourCheckpoint.sequence_order"
    )
    assignments = relationship(
        "FieldOfficerTourAssignment",
        back_populates="tour",
        foreign_keys="[FieldOfficerTourAssignment.tour_oid, FieldOfficerTourAssignment.branch_oid]"
    )
    visits = relationship(
        "FieldOfficerTourVisit",
        back_populates="tour",
        foreign_keys="[FieldOfficerTourVisit.tour_oid, FieldOfficerTourVisit.branch_oid]"
    )

    __table_args__ = (
        UniqueConstraint("v_branch_tour_code", name="uq_fot_branch_tour_code"),
        UniqueConstraint("oid", "branch_oid", name="uq_fot_oid_branch"),
        Index("idx_fot_branch", "branch_oid"),
        Index("idx_fot_active", "is_active", "deleted_at"),
        Index("idx_fot_created_by", "created_by_employee_oid"),
    )


class FieldOfficerTourCheckpoint(Base):
    """
    Physical inspection checkpoint within a tour.
    Enforces geofencing and QR scan criteria.
    """
    __tablename__ = "FIELD_OFFICER_TOUR_CHECKPOINTS"

    oid = Column(BigInteger, primary_key=True, autoincrement=True)
    tour_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_TOURS.oid", ondelete="RESTRICT"), nullable=False)
    checkpoint_name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    sequence_order = Column(Integer, nullable=False)
    is_mandatory = Column(Boolean, nullable=False, default=True, server_default=text("'1'"))
    verification_mode = Column(
        Enum("GPS_ONLY", "QR_ONLY", "GPS_OR_QR", "GPS_AND_QR", name="fo_checkpoint_verification_mode"),
        nullable=False,
        default="GPS_ONLY",
        server_default=text("'GPS_ONLY'")
    )
    target_latitude = Column(Numeric(10, 8), nullable=True)
    target_longitude = Column(Numeric(11, 8), nullable=True)
    geofence_radius_meters = Column(Integer, nullable=False, default=50, server_default=text("'50'"))
    qr_code_value = Column(String(100), nullable=True)
    qr_secret_key_encrypted = Column(String(255), nullable=True)
    qr_rotation_interval_seconds = Column(Integer, nullable=True, default=30, server_default=text("'30'"))
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("'1'"))
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow, server_default=text("CURRENT_TIMESTAMP"))
    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        server_default=text("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP")
    )
    deleted_at = Column(DateTime, nullable=True)

    # Stored virtual generated column for active sequence uniqueness
    v_active_checkpoint_seq = Column(
        String(80),
        Computed("IF(is_active = 1 AND deleted_at IS NULL, CONCAT(tour_oid, '_', sequence_order), NULL)", persisted=True),
        nullable=True
    )

    # Relationships (delete-orphan removed)
    tour = relationship("FieldOfficerTour", back_populates="checkpoints")
    questions = relationship(
        "FieldOfficerTourQuestion",
        back_populates="checkpoint",
        order_by="FieldOfficerTourQuestion.sequence_order"
    )
    checkpoint_visits = relationship("FieldOfficerTourCheckpointVisit", back_populates="checkpoint")

    __table_args__ = (
        UniqueConstraint("v_active_checkpoint_seq", name="uq_fotc_tour_active_seq"),
        Index("idx_fotc_tour", "tour_oid"),
        Index("idx_fotc_active", "is_active", "deleted_at"),
        CheckConstraint(
            "(verification_mode = 'QR_ONLY') OR (target_latitude IS NOT NULL AND target_longitude IS NOT NULL)",
            name="chk_fotc_gps_coords"
        ),
        CheckConstraint(
            "(verification_mode = 'GPS_ONLY') OR (qr_code_value IS NOT NULL OR qr_secret_key_encrypted IS NOT NULL)",
            name="chk_fotc_qr_val"
        ),
    )


class FieldOfficerTourQuestion(Base):
    """
    Checklist inspection question nested under a checkpoint.
    """
    __tablename__ = "FIELD_OFFICER_TOUR_QUESTIONS"

    oid = Column(BigInteger, primary_key=True, autoincrement=True)
    checkpoint_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_TOUR_CHECKPOINTS.oid", ondelete="RESTRICT"), nullable=False)
    question_text = Column(String(500), nullable=False)
    sequence_order = Column(Integer, nullable=False)
    response_type = Column(
        Enum("YES_NO", "SATISFACTORY_UNSATISFACTORY", "RATING", "TEXT", "MULTIPLE_CHOICE", name="fo_question_response_type"),
        nullable=False,
        default="YES_NO",
        server_default=text("'YES_NO'")
    )
    options_json = Column(JSON, nullable=True)
    is_mandatory = Column(Boolean, nullable=False, default=True, server_default=text("'1'"))
    is_critical = Column(Boolean, nullable=False, default=False, server_default=text("'0'"))
    failure_values_json = Column(JSON, nullable=True)
    photo_required = Column(Boolean, nullable=False, default=False, server_default=text("'0'"))
    min_photos = Column(Integer, nullable=False, default=0, server_default=text("'0'"))
    max_photos = Column(Integer, nullable=False, default=3, server_default=text("'3'"))
    comment_required_on_failure = Column(Boolean, nullable=False, default=False, server_default=text("'0'"))
    is_active = Column(Boolean, nullable=False, default=True, server_default=text("'1'"))
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow, server_default=text("CURRENT_TIMESTAMP"))
    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        server_default=text("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP")
    )
    deleted_at = Column(DateTime, nullable=True)

    # Stored virtual generated column for active question sequence uniqueness
    v_active_question_seq = Column(
        String(80),
        Computed("IF(is_active = 1 AND deleted_at IS NULL, CONCAT(checkpoint_oid, '_', sequence_order), NULL)", persisted=True),
        nullable=True
    )

    # Relationships
    checkpoint = relationship("FieldOfficerTourCheckpoint", back_populates="questions")
    responses = relationship(
        "FieldOfficerTourResponse",
        back_populates="question",
        foreign_keys="[FieldOfficerTourResponse.question_oid, FieldOfficerTourResponse.checkpoint_oid]"
    )

    __table_args__ = (
        UniqueConstraint("v_active_question_seq", name="uq_fotq_checkpoint_active_seq"),
        UniqueConstraint("oid", "checkpoint_oid", name="uq_fotq_oid_checkpoint"),
        Index("idx_fotq_checkpoint", "checkpoint_oid"),
        Index("idx_fotq_active", "is_active", "deleted_at"),
        CheckConstraint("min_photos <= max_photos AND min_photos >= 0", name="chk_fotq_photo_limits"),
    )


class FieldOfficerTourAssignment(Base):
    """
    Site-to-Tour assignment mapping.
    Governs tour availability, execution order, and frequency for sites.
    Cross-branch assignments are strictly prevented via fk_fota_tour_branch.
    """
    __tablename__ = "FIELD_OFFICER_TOUR_ASSIGNMENTS"

    oid = Column(BigInteger, primary_key=True, autoincrement=True)
    site_oid = Column(BigInteger, ForeignKey("SITE.oid", ondelete="RESTRICT"), nullable=False)
    tour_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_TOURS.oid", ondelete="RESTRICT"), nullable=False)
    branch_oid = Column(BigInteger, ForeignKey("BRANCH.oid", ondelete="RESTRICT"), nullable=False)
    tour_sequence = Column(Integer, nullable=False, default=1, server_default=text("'1'"))
    assignment_frequency = Column(
        Enum("EVERY_VISIT", "DAILY", "WEEKLY", "FORTNIGHTLY", "MONTHLY", "ON_DEMAND", name="fo_assignment_frequency"),
        nullable=False,
        default="EVERY_VISIT",
        server_default=text("'EVERY_VISIT'")
    )
    status = Column(Enum("ACTIVE", "INACTIVE", name="fo_assignment_status"), nullable=False, default="ACTIVE", server_default=text("'ACTIVE'"))
    created_by_employee_oid = Column(BigInteger, ForeignKey("EMPLOYEE.oid", ondelete="RESTRICT"), nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow, server_default=text("CURRENT_TIMESTAMP"))
    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        server_default=text("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP")
    )
    deleted_at = Column(DateTime, nullable=True)

    # Stored virtual generated columns for active site-tour and site-sequence uniqueness
    v_active_site_tour = Column(
        String(80),
        Computed("IF(status = 'ACTIVE' AND deleted_at IS NULL, CONCAT(site_oid, '_', tour_oid), NULL)", persisted=True),
        nullable=True
    )
    v_active_site_seq = Column(
        String(80),
        Computed("IF(status = 'ACTIVE' AND deleted_at IS NULL, CONCAT(site_oid, '_', tour_sequence), NULL)", persisted=True),
        nullable=True
    )

    # Relationships
    tour = relationship(
        "FieldOfficerTour",
        back_populates="assignments",
        foreign_keys=[tour_oid, branch_oid]
    )
    site = relationship("Site")

    __table_args__ = (
        UniqueConstraint("v_active_site_tour", name="uq_fota_active_site_tour"),
        UniqueConstraint("v_active_site_seq", name="uq_fota_active_site_seq"),
        Index("idx_fota_site", "site_oid"),
        Index("idx_fota_tour", "tour_oid"),
        Index("idx_fota_branch", "branch_oid"),
        Index("idx_fota_created_by", "created_by_employee_oid"),
        ForeignKeyConstraint(
            ["tour_oid", "branch_oid"],
            ["FIELD_OFFICER_TOURS.oid", "FIELD_OFFICER_TOURS.branch_oid"],
            name="fk_fota_tour_branch",
            ondelete="RESTRICT"
        ),
    )


class FieldOfficerTourVisit(Base):
    """
    Tour execution visit instance.
    Seals immutable snapshot of tour definition at visit start.
    Historical records must be retained: delete-orphan cascade is strictly omitted.
    """
    __tablename__ = "FIELD_OFFICER_TOUR_VISITS"

    oid = Column(BigInteger, primary_key=True, autoincrement=True)
    visit_uid = Column(String(64), nullable=False)
    tour_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_TOURS.oid", ondelete="RESTRICT"), nullable=False)
    branch_oid = Column(BigInteger, ForeignKey("BRANCH.oid", ondelete="RESTRICT"), nullable=False)
    officer_oid = Column(BigInteger, ForeignKey("EMPLOYEE.oid", ondelete="RESTRICT"), nullable=False)
    is_planned_visit = Column(Boolean, nullable=False, default=True, server_default=text("'1'"))
    site_oid = Column(BigInteger, ForeignKey("SITE.oid", ondelete="RESTRICT"), nullable=True)
    custom_visit_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_NEW_CLIENT_VISITS.oid", ondelete="RESTRICT"), nullable=True)
    planned_visit_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_ASSIGNED_VISITS.oid", ondelete="RESTRICT"), nullable=True)
    planned_site_frequency_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_VISIT_FREQUENCY.oid", ondelete="RESTRICT"), nullable=True)
    session_oid = Column(Integer, ForeignKey("SITE_VISIT_SESSIONS.oid", ondelete="RESTRICT"), nullable=True)
    execution_source = Column(
        Enum("MOBILE_APP", "WEB_PORTAL", name="fo_execution_source"),
        nullable=False,
        default="MOBILE_APP",
        server_default=text("'MOBILE_APP'")
    )
    status = Column(
        Enum("IN_PROGRESS", "COMPLETED", "ABANDONED", "REVIEWED", name="fo_visit_status"),
        nullable=False,
        default="IN_PROGRESS",
        server_default=text("'IN_PROGRESS'")
    )
    started_at = Column(DateTime, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    start_latitude = Column(Numeric(10, 8), nullable=True)
    start_longitude = Column(Numeric(11, 8), nullable=True)
    completion_latitude = Column(Numeric(10, 8), nullable=True)
    completion_longitude = Column(Numeric(11, 8), nullable=True)
    tour_snapshot_json = Column(JSON, nullable=False)
    summary_notes = Column(Text, nullable=True)
    total_checkpoints_count = Column(Integer, nullable=False, default=0, server_default=text("'0'"))
    verified_checkpoints_count = Column(Integer, nullable=False, default=0, server_default=text("'0'"))
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow, server_default=text("CURRENT_TIMESTAMP"))
    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        server_default=text("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP")
    )

    # Relationships (delete-orphan strictly omitted: historical execution records must be retained)
    tour = relationship(
        "FieldOfficerTour",
        back_populates="visits",
        foreign_keys=[tour_oid, branch_oid]
    )
    checkpoint_visits = relationship("FieldOfficerTourCheckpointVisit", back_populates="tour_visit")
    responses = relationship("FieldOfficerTourResponse", back_populates="tour_visit")
    notifications = relationship("FieldOfficerNotificationOutbox", back_populates="tour_visit")

    __table_args__ = (
        UniqueConstraint("visit_uid", name="uq_fotv_visit_uid"),
        Index("idx_fotv_sched_lookup", "site_oid", "tour_oid", "status", "completed_at"),
        Index("idx_fotv_custom_sched_lookup", "custom_visit_oid", "tour_oid", "status", "completed_at"),
        Index("idx_fotv_tour", "tour_oid"),
        Index("idx_fotv_branch", "branch_oid"),
        Index("idx_fotv_officer", "officer_oid"),
        Index("idx_fotv_session", "session_oid"),
        Index("idx_fotv_status_started", "status", "started_at"),
        ForeignKeyConstraint(
            ["tour_oid", "branch_oid"],
            ["FIELD_OFFICER_TOURS.oid", "FIELD_OFFICER_TOURS.branch_oid"],
            name="fk_fotv_tour_branch",
            ondelete="RESTRICT"
        ),
        CheckConstraint(
            "((site_oid IS NOT NULL AND custom_visit_oid IS NULL) OR (site_oid IS NULL AND custom_visit_oid IS NOT NULL))",
            name="chk_fotv_site_xor_custom"
        ),
        CheckConstraint(
            "((is_planned_visit = 1 AND site_oid IS NOT NULL AND custom_visit_oid IS NULL AND planned_visit_oid IS NOT NULL AND planned_site_frequency_oid IS NOT NULL) OR "
            "(is_planned_visit = 1 AND site_oid IS NULL AND custom_visit_oid IS NOT NULL AND planned_visit_oid IS NOT NULL AND planned_site_frequency_oid IS NULL) OR "
            "(is_planned_visit = 0 AND planned_visit_oid IS NULL AND planned_site_frequency_oid IS NULL))",
            name="chk_fotv_planned_fk"
        ),
    )


class FieldOfficerTourCheckpointVisit(Base):
    """
    Execution and location verification record for an individual checkpoint during a tour visit.
    Tracks sequential GPS/QR attempt history atomically.
    Historical evidence must be retained: delete-orphan cascade is strictly omitted.
    """
    __tablename__ = "FIELD_OFFICER_TOUR_CHECKPOINT_VISITS"

    oid = Column(BigInteger, primary_key=True, autoincrement=True)
    tour_visit_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_TOUR_VISITS.oid", ondelete="RESTRICT"), nullable=False)
    checkpoint_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_TOUR_CHECKPOINTS.oid", ondelete="RESTRICT"), nullable=False)
    checkpoint_name_snapshot = Column(String(150), nullable=False)
    sequence_order_snapshot = Column(Integer, nullable=False)
    is_mandatory_snapshot = Column(Boolean, nullable=False, default=True, server_default=text("'1'"))
    verification_mode_snapshot = Column(
        Enum("GPS_ONLY", "QR_ONLY", "GPS_OR_QR", "GPS_AND_QR", name="fo_cp_visit_verification_mode"),
        nullable=False
    )
    verification_status = Column(
        Enum("PENDING_VERIFICATION", "VERIFIED", "FAILED_OUT_OF_BOUNDS", "FAILED_INACCURATE_GPS", "FAILED_INVALID_QR", "FAILED_MISSING_EVIDENCE", "MISSED", name="fo_verification_status"),
        nullable=False,
        default="PENDING_VERIFICATION",
        server_default=text("'PENDING_VERIFICATION'")
    )
    attempt_count = Column(Integer, nullable=False, default=0, server_default=text("'0'"))
    submitted_latitude = Column(Numeric(10, 8), nullable=True)
    submitted_longitude = Column(Numeric(11, 8), nullable=True)
    gps_accuracy_meters = Column(Float, nullable=True)
    calculated_distance_meters = Column(Float, nullable=True)
    qr_code_scanned = Column(String(100), nullable=True)
    failure_reason = Column(String(255), nullable=True)
    attempts_history_json = Column(JSON, nullable=False, server_default=text("(JSON_ARRAY())"))
    client_verified_at = Column(DateTime, nullable=True)
    server_verified_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow, server_default=text("CURRENT_TIMESTAMP"))
    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        server_default=text("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP")
    )

    # Relationships
    tour_visit = relationship("FieldOfficerTourVisit", back_populates="checkpoint_visits")
    checkpoint = relationship("FieldOfficerTourCheckpoint", back_populates="checkpoint_visits")

    __table_args__ = (
        UniqueConstraint("tour_visit_oid", "checkpoint_oid", name="uq_fotcv_visit_checkpoint"),
        Index("idx_fotcv_visit", "tour_visit_oid"),
        Index("idx_fotcv_checkpoint", "checkpoint_oid"),
        Index("idx_fotcv_status", "verification_status"),
        CheckConstraint("attempt_count = JSON_LENGTH(attempts_history_json)", name="chk_fotcv_attempt_count"),
    )


class FieldOfficerTourResponse(Base):
    """
    Checklist response and photo evidence record for an individual question during a tour visit.
    Historical evidence must be retained: delete-orphan cascade is strictly omitted.
    """
    __tablename__ = "FIELD_OFFICER_TOUR_RESPONSES"

    oid = Column(BigInteger, primary_key=True, autoincrement=True)
    tour_visit_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_TOUR_VISITS.oid", ondelete="RESTRICT"), nullable=False)
    checkpoint_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_TOUR_CHECKPOINTS.oid", ondelete="RESTRICT"), nullable=False)
    question_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_TOUR_QUESTIONS.oid", ondelete="RESTRICT"), nullable=False)
    question_text_snapshot = Column(String(500), nullable=False)
    response_type_snapshot = Column(
        Enum("YES_NO", "SATISFACTORY_UNSATISFACTORY", "RATING", "TEXT", "MULTIPLE_CHOICE", name="fo_resp_type_snapshot"),
        nullable=False
    )
    is_mandatory_snapshot = Column(Boolean, nullable=False, default=True, server_default=text("'1'"))
    is_critical_snapshot = Column(Boolean, nullable=False, default=False, server_default=text("'0'"))
    response_text = Column(Text, nullable=True)
    rating_value = Column(TINYINT, nullable=True)
    selected_options_json = Column(JSON, nullable=True)
    is_failed = Column(Boolean, nullable=False, default=False, server_default=text("'0'"))
    photos_json = Column(JSON, nullable=True)
    notes = Column(Text, nullable=True)
    server_revision = Column(Integer, nullable=False, default=1, server_default=text("'1'"))
    submitted_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow, server_default=text("CURRENT_TIMESTAMP"))
    updated_at = Column(
        DateTime,
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        server_default=text("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP")
    )

    # Relationships
    tour_visit = relationship("FieldOfficerTourVisit", back_populates="responses")
    question = relationship(
        "FieldOfficerTourQuestion",
        back_populates="responses",
        foreign_keys=[question_oid, checkpoint_oid]
    )

    __table_args__ = (
        UniqueConstraint("tour_visit_oid", "checkpoint_oid", "question_oid", name="uq_fotr_visit_checkpoint_question"),
        Index("idx_fotr_visit", "tour_visit_oid"),
        Index("idx_fotr_checkpoint", "checkpoint_oid"),
        Index("idx_fotr_question", "question_oid"),
        ForeignKeyConstraint(
            ["question_oid", "checkpoint_oid"],
            ["FIELD_OFFICER_TOUR_QUESTIONS.oid", "FIELD_OFFICER_TOUR_QUESTIONS.checkpoint_oid"],
            name="fk_fotr_question_checkpoint",
            ondelete="RESTRICT"
        ),
        CheckConstraint("rating_value IS NULL OR (rating_value >= 1 AND rating_value <= 5)", name="chk_fotr_rating"),
    )


class FieldOfficerNotificationOutbox(Base):
    """
    Transactional notification outbox.
    Decouples database transaction commit from external SMS/Push/Email dispatch,
    while serving as the internal in-app alert inbox for Area Managers.
    """
    __tablename__ = "FIELD_OFFICER_NOTIFICATION_OUTBOX"

    oid = Column(BigInteger, primary_key=True, autoincrement=True)
    tour_visit_oid = Column(BigInteger, ForeignKey("FIELD_OFFICER_TOUR_VISITS.oid", ondelete="RESTRICT"), nullable=False)
    event_type = Column(String(50), nullable=False)
    idempotency_key = Column(String(150), nullable=False)
    recipient_user_account_oid = Column(BigInteger, ForeignKey("USER_ACCOUNT.oid", ondelete="RESTRICT"), nullable=False)
    notification_channel = Column(
        Enum("PUSH", "SMS", "EMAIL", "DASHBOARD_ALERT", name="fo_notification_channel"),
        nullable=False
    )
    payload_json = Column(JSON, nullable=False)
    status = Column(
        Enum("PENDING", "PROCESSING", "SENT", "FAILED", name="fo_outbox_status"),
        nullable=False,
        default="PENDING",
        server_default=text("'PENDING'")
    )
    retry_count = Column(Integer, nullable=False, default=0, server_default=text("'0'"))
    max_retries = Column(Integer, nullable=False, default=3, server_default=text("'3'"))
    last_error = Column(Text, nullable=True)
    worker_id = Column(String(64), nullable=True)
    claim_token = Column(String(64), nullable=True)
    lease_expires_at = Column(DateTime, nullable=True)
    is_read = Column(Boolean, nullable=False, default=False, server_default=text("'0'"))
    read_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow, server_default=text("CURRENT_TIMESTAMP"))
    sent_at = Column(DateTime, nullable=True)

    # Relationships
    tour_visit = relationship("FieldOfficerTourVisit", back_populates="notifications")

    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_fono_idempotency_key"),
        Index("idx_fono_status_lease", "status", "lease_expires_at"),
        Index("idx_fono_visit", "tour_visit_oid"),
        Index("idx_fono_recipient_channel", "recipient_user_account_oid", "notification_channel", "is_read"),
    )
