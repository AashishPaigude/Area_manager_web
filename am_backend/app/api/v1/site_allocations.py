from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.dependencies.auth import require_manager_or_admin_context
from app.schemas.user_context import UserContext
from app.schemas.site_allocation import (
    OfficerAllocationSummary,
    AllocatedSiteDetail,
    AvailableSiteDetail,
    SiteAllocationRecord,
    AllocateSitesRequest,
    DeallocateSiteRequest,
    BatchDeallocateRequest,
    AllocationActionResponse,
)
from app.services.site_allocation_service import SiteAllocationService

router = APIRouter()


@router.get("/officers", response_model=List[OfficerAllocationSummary])
def get_officers_allocation_summary(
    branch_oid: Optional[int] = Query(None, description="Optional Branch OID filter"),
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> List[OfficerAllocationSummary]:
    """Retrieve all eligible Field Officers with their active allocated site counts."""
    return SiteAllocationService.get_officers_summary(
        db=db, current_user=current_user, branch_oid=branch_oid
    )


@router.get("/sites-summary", response_model=List[SiteAllocationRecord])
def get_sites_allocation_summary(
    branch_oid: Optional[int] = Query(None, description="Optional Branch OID filter"),
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> List[SiteAllocationRecord]:
    """Retrieve all operational sites with their actively assigned Field Officers."""
    return SiteAllocationService.get_sites_summary(
        db=db, current_user=current_user, branch_oid=branch_oid
    )


@router.get("/officers/{officer_oid}/sites", response_model=List[AllocatedSiteDetail])
def get_officer_allocated_sites(
    officer_oid: int,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> List[AllocatedSiteDetail]:
    """Retrieve active allocated sites for a specific Field Officer."""
    return SiteAllocationService.get_active_allocations_for_officer(
        db=db, current_user=current_user, employee_oid=officer_oid
    )


@router.get("/officers/{officer_oid}/available-sites", response_model=List[AvailableSiteDetail])
def get_officer_available_sites(
    officer_oid: int,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> List[AvailableSiteDetail]:
    """Retrieve available unallocated sites in the Field Officer's exact branch."""
    return SiteAllocationService.get_available_sites_for_officer(
        db=db, current_user=current_user, employee_oid=officer_oid
    )


@router.post("/allocate", response_model=AllocationActionResponse, status_code=status.HTTP_201_CREATED)
def allocate_sites_to_officer(
    payload: AllocateSitesRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> AllocationActionResponse:
    """Allocate one or more sites to an existing Field Officer under strict branch matching."""
    return SiteAllocationService.allocate_sites(
        db=db, current_user=current_user, payload=payload
    )


@router.post("/deallocate", response_model=AllocationActionResponse)
def deallocate_site(
    payload: DeallocateSiteRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> AllocationActionResponse:
    """Deactivate a site allocation while preserving audit history."""
    return SiteAllocationService.deallocate_site(
        db=db, current_user=current_user, allocation_oid=payload.allocation_oid, notes=payload.notes
    )


@router.post("/batch-deallocate", response_model=AllocationActionResponse)
def batch_deallocate_sites(
    payload: BatchDeallocateRequest,
    current_user: UserContext = Depends(require_manager_or_admin_context),
    db: Session = Depends(get_db),
) -> AllocationActionResponse:
    """Batch deactivate multiple site allocations while preserving audit history."""
    return SiteAllocationService.batch_deallocate_sites(
        db=db, current_user=current_user, allocation_oids=payload.allocation_oids, notes=payload.notes
    )
