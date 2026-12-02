from datetime import datetime
from typing import List, Optional, Any, Dict
from pydantic import BaseModel, ConfigDict, Field, model_validator


class QuestionSnapshot(BaseModel):
    oid: int
    checkpoint_oid: int
    question_text: str
    sequence_order: int
    response_type: str
    options_json: Optional[Any] = None
    is_mandatory: bool = True
    is_critical: bool = False
    failure_values_json: Optional[Any] = None
    photo_required: bool = False
    min_photos: int = 0
    max_photos: int = 3
    comment_required_on_failure: bool = False

    model_config = ConfigDict(from_attributes=True)


class CheckpointSnapshot(BaseModel):
    oid: int
    tour_oid: int
    checkpoint_name: str
    sequence_order: int
    is_mandatory: bool = True
    verification_mode: str = "GPS_ONLY"
    target_latitude: Optional[float] = None
    target_longitude: Optional[float] = None
    geofence_radius_meters: int = 50
    qr_code_value: Optional[str] = None
    qr_rotation_interval_seconds: Optional[int] = 30
    questions: List[QuestionSnapshot] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class TourSnapshot(BaseModel):
    tour_oid: int
    branch_oid: int
    tour_code: str
    tour_name: str
    estimated_duration_minutes: int = 60
    is_mandatory: bool = True
    allow_ad_hoc_execution: bool = False
    snapshot_version: int = 1
    generated_at: str
    checkpoints: List[CheckpointSnapshot] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


# =============================================================================
# TOUR TEMPLATE REQUEST SCHEMAS
# =============================================================================

class CreateTourRequest(BaseModel):
    branch_oid: int
    tour_code: Optional[str] = None
    tour_name: str
    description: Optional[str] = None
    estimated_duration_minutes: int = 60
    is_mandatory: bool = True
    allow_ad_hoc_execution: bool = False
    site_oid: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)


class UpdateTourRequest(BaseModel):
    tour_name: Optional[str] = None
    description: Optional[str] = None
    estimated_duration_minutes: Optional[int] = None
    is_mandatory: Optional[bool] = None
    allow_ad_hoc_execution: Optional[bool] = None
    is_active: Optional[bool] = None
    site_oid: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)


class CreateCheckpointRequest(BaseModel):
    checkpoint_name: str
    description: Optional[str] = None
    sequence_order: int
    is_mandatory: bool = True
    verification_mode: str = "GPS_ONLY"
    target_latitude: Optional[float] = None
    target_longitude: Optional[float] = None
    geofence_radius_meters: int = 50
    qr_code_value: Optional[str] = None
    qr_rotation_interval_seconds: Optional[int] = 30

    model_config = ConfigDict(from_attributes=True)


class UpdateCheckpointRequest(BaseModel):
    checkpoint_name: Optional[str] = None
    description: Optional[str] = None
    sequence_order: Optional[int] = None
    is_mandatory: Optional[bool] = None
    verification_mode: Optional[str] = None
    target_latitude: Optional[float] = None
    target_longitude: Optional[float] = None
    geofence_radius_meters: Optional[int] = None
    qr_code_value: Optional[str] = None
    qr_rotation_interval_seconds: Optional[int] = None
    is_active: Optional[bool] = None

    model_config = ConfigDict(from_attributes=True)


class CreateQuestionRequest(BaseModel):
    question_text: str
    sequence_order: int
    response_type: str = "YES_NO"
    options_json: Optional[Any] = None
    is_mandatory: bool = True
    is_critical: bool = False
    failure_values_json: Optional[Any] = None
    photo_required: bool = False
    min_photos: int = 0
    max_photos: int = 3
    comment_required_on_failure: bool = False

    model_config = ConfigDict(from_attributes=True)



class PatrolQuestionItem(BaseModel):
    oid: int
    text: str
    response_type: str
    industry: Optional[str] = None
    category: Optional[str] = None
    options: Optional[Any] = None
    usage_count: Optional[int] = 0

    model_config = ConfigDict(from_attributes=True)


class CreatePatrolQuestionRequest(BaseModel):
    text: str
    response_type: str = "YES_NO"
    industry: Optional[str] = "General Facility"
    category: Optional[str] = "General"
    options: Optional[Any] = None


class UpdatePatrolQuestionRequest(BaseModel):
    text: Optional[str] = None
    response_type: Optional[str] = None
    industry: Optional[str] = None
    category: Optional[str] = None
    options: Optional[Any] = None


class UpdateQuestionRequest(BaseModel):
    question_text: Optional[str] = None
    sequence_order: Optional[int] = None
    response_type: Optional[str] = None
    options_json: Optional[Any] = None
    is_mandatory: Optional[bool] = None
    is_critical: Optional[bool] = None
    failure_values_json: Optional[Any] = None
    photo_required: Optional[bool] = None
    min_photos: Optional[int] = None
    max_photos: Optional[int] = None
    comment_required_on_failure: Optional[bool] = None
    is_active: Optional[bool] = None

    model_config = ConfigDict(from_attributes=True)


# =============================================================================
# ASSIGNMENT SCHEMAS
# =============================================================================

class CreateTourAssignmentRequest(BaseModel):
    site_oid: int
    tour_oid: int
    branch_oid: int
    tour_sequence: int = 1
    assignment_frequency: str = "EVERY_VISIT"

    model_config = ConfigDict(from_attributes=True)


class BulkCreateTourAssignmentRequest(BaseModel):
    assignments: List[CreateTourAssignmentRequest]

    model_config = ConfigDict(from_attributes=True)


class UpdateTourAssignmentRequest(BaseModel):
    site_oid: Optional[int] = None
    tour_oid: Optional[int] = None
    tour_sequence: Optional[int] = None
    assignment_frequency: Optional[str] = None
    status: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# =============================================================================
# VISIT & EXECUTION SCHEMAS
# =============================================================================

class StartTourVisitRequest(BaseModel):
    tour_oid: int
    visit_uid: Optional[str] = None
    site_oid: Optional[int] = None
    custom_visit_oid: Optional[int] = None
    is_planned_visit: bool = True
    planned_visit_oid: Optional[int] = None
    planned_site_frequency_oid: Optional[int] = None
    session_oid: Optional[int] = None
    start_latitude: Optional[float] = None
    start_longitude: Optional[float] = None
    execution_source: str = "MOBILE_APP"

    model_config = ConfigDict(from_attributes=True)


class SubmitCheckpointVerificationRequest(BaseModel):
    checkpoint_oid: int
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    accuracy_meters: Optional[float] = None
    qr_code_scanned: Optional[str] = None
    client_timestamp: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class SubmitQuestionResponseRequest(BaseModel):
    checkpoint_oid: int
    question_oid: int
    response_text: Optional[str] = None
    rating_value: Optional[int] = None
    selected_options_json: Optional[Any] = None
    photos_json: Optional[Any] = None
    notes: Optional[str] = None
    submitted_at: datetime = Field(default_factory=datetime.utcnow)

    model_config = ConfigDict(from_attributes=True)


class OfflineTourSyncBundle(BaseModel):
    visit_uid: str
    tour_visit_oid: Optional[int] = None
    checkpoint_verifications: List[SubmitCheckpointVerificationRequest] = Field(default_factory=list)
    question_responses: List[SubmitQuestionResponseRequest] = Field(default_factory=list)
    checkpoints: Optional[List[SubmitCheckpointVerificationRequest]] = None
    responses: Optional[List[SubmitQuestionResponseRequest]] = None
    completed_at: Optional[datetime] = None
    completion_latitude: Optional[float] = None
    completion_longitude: Optional[float] = None
    summary_notes: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def normalize_aliases(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if "checkpoints" in data and not data.get("checkpoint_verifications"):
                data["checkpoint_verifications"] = data["checkpoints"]
            if "responses" in data and not data.get("question_responses"):
                data["question_responses"] = data["responses"]
        return data

    model_config = ConfigDict(from_attributes=True)


# =============================================================================
# REORDERING & BATCH ASSIGNMENT SCHEMAS
# =============================================================================

class ReorderItem(BaseModel):
    oid: int
    sequence_order: int

    model_config = ConfigDict(from_attributes=True)


class ReorderRequest(BaseModel):
    items: List[ReorderItem]

    model_config = ConfigDict(from_attributes=True)


class AssignTourToSitesRequest(BaseModel):
    tour_oid: int
    site_oids: List[int]
    branch_oid: int
    tour_sequence: int = 1
    assignment_frequency: str = "EVERY_VISIT"

    model_config = ConfigDict(from_attributes=True)


# =============================================================================
# EXECUTION COMPLETION & NOTIFICATION OUTBOX SCHEMAS
# =============================================================================

class CompleteTourVisitRequest(BaseModel):
    completion_latitude: Optional[float] = None
    completion_longitude: Optional[float] = None
    summary_notes: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class ClaimOutboxRequest(BaseModel):
    worker_id: str
    limit: int = 10
    lease_seconds: int = 60

    model_config = ConfigDict(from_attributes=True)


class AcknowledgeNotificationRequest(BaseModel):
    claim_token: str
    status: str  # SENT or FAILED
    last_error: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
