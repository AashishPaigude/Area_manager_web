from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class AssignedOfficerBadge(BaseModel):
    employee_oid: int
    name: str
    emp_code: Optional[str] = None
    allocation_oid: Optional[int] = None
    assigned_at: Optional[datetime] = None
    assigned_by: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class AllocatedSiteDetail(BaseModel):
    allocation_oid: int
    site_oid: int
    site_name: str
    short_name: Optional[str] = None
    unit_code: Optional[str] = None
    branch_oid: int
    branch_name: Optional[str] = None
    client_oid: Optional[int] = None
    client_name: Optional[str] = None
    assigned_by: str
    assigned_at: datetime
    notes: Optional[str] = None
    co_assigned_officers: List[AssignedOfficerBadge] = []

    model_config = ConfigDict(from_attributes=True)


class OfficerAllocationSummary(BaseModel):
    employee_oid: int
    emp_code: Optional[str] = None
    name: str
    branch_oid: int
    branch_name: Optional[str] = None
    area_manager_oid: Optional[int] = None
    is_dedicated: bool = False
    active_sites_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class AvailableSiteDetail(BaseModel):
    site_oid: int
    site_name: str
    short_name: Optional[str] = None
    unit_code: Optional[str] = None
    branch_oid: int
    branch_name: Optional[str] = None
    client_oid: Optional[int] = None
    client_name: Optional[str] = None
    assigned_officers: List[AssignedOfficerBadge] = []

    model_config = ConfigDict(from_attributes=True)


class SiteAllocationRecord(BaseModel):
    site_oid: int
    site_name: str
    short_name: Optional[str] = None
    unit_code: Optional[str] = None
    branch_oid: int
    branch_name: Optional[str] = None
    client_oid: Optional[int] = None
    client_name: Optional[str] = None
    assigned_officers: List[AssignedOfficerBadge] = []
    total_officers: int = 0

    model_config = ConfigDict(from_attributes=True)


class AllocateSitesRequest(BaseModel):
    employee_oid: int = Field(..., description="Target Field Officer employee OID")
    site_oids: List[int] = Field(..., min_length=1, description="List of Site OIDs to allocate")
    notes: Optional[str] = Field(None, max_length=255, description="Optional notes/remarks for the allocation")


class DeallocateSiteRequest(BaseModel):
    allocation_oid: int = Field(..., description="Allocation record primary key OID")
    notes: Optional[str] = Field(None, max_length=255, description="Optional deallocation reason/notes")


class BatchDeallocateRequest(BaseModel):
    allocation_oids: List[int] = Field(..., min_length=1, description="List of allocation record primary keys to deactivate")
    notes: Optional[str] = Field(None, max_length=255, description="Optional deallocation reason/notes")


class AllocationActionResponse(BaseModel):
    success: bool
    message: str
    affected_count: int = 0
