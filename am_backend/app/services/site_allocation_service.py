from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import and_
import logging

from app.models.employee import Employee
from app.models.site import Site
from app.models.field_officer_site_assignment import FieldOfficerSiteAssignment
from app.core.security import ensure_manager_or_admin
from app.schemas.user_context import UserContext
from app.schemas.site_allocation import (
    OfficerAllocationSummary,
    AllocatedSiteDetail,
    AvailableSiteDetail,
    SiteAllocationRecord,
    AllocateSitesRequest,
    AllocationActionResponse,
)
from app.repositories.site_allocation_repository import SiteAllocationRepository

logger = logging.getLogger(__name__)


class SiteAllocationService:

    @staticmethod
    def _validate_officer_access(current_user: UserContext, officer: Employee) -> None:
        """Verify if current_user has permission to view or manage the given Field Officer."""
        ensure_manager_or_admin(current_user, action="manage site allocations")
        if current_user.is_admin():
            return

        allowed = current_user.get_authorized_branch_oids() or []

        # 1. Direct assignment to this Area Manager
        if current_user.area_manager_oid is not None and officer.AREA_MANAGER_OID == current_user.area_manager_oid:
            return

        # 2. Officer is in authorized branches and not assigned to a different Area Manager
        if officer.BRANCH in allowed:
            if officer.AREA_MANAGER_OID is None or officer.AREA_MANAGER_OID == current_user.area_manager_oid:
                return

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied: Field Officer {officer.name} is not assigned to your account or authorized branches",
        )

    @staticmethod
    def get_officers_summary(
        db: Session,
        current_user: UserContext,
        branch_oid: Optional[int] = None,
    ) -> List[OfficerAllocationSummary]:
        """Fetch eligible active Field Officers scoped to current user's branch permissions."""
        ensure_manager_or_admin(current_user, action="view officer site allocations")
        if branch_oid is not None:
            current_user.validate_branch_access(branch_oid)

        allowed_branches = current_user.resolve_scoped_branch_oids(branch_oid)
        return SiteAllocationRepository.get_officers_summary(
            db=db,
            branch_oid=branch_oid,
            allowed_branches=allowed_branches,
            area_manager_oid=current_user.area_manager_oid,
            is_admin=current_user.is_admin(),
        )

    @staticmethod
    def get_sites_summary(
        db: Session,
        current_user: UserContext,
        branch_oid: Optional[int] = None,
    ) -> List[SiteAllocationRecord]:
        """Fetch all operational sites with their active officer allocations, scoped to user branch access."""
        ensure_manager_or_admin(current_user, action="view site allocation records")
        if branch_oid is not None:
            current_user.validate_branch_access(branch_oid)

        allowed_branches = current_user.resolve_scoped_branch_oids(branch_oid)
        return SiteAllocationRepository.get_sites_summary(
            db=db,
            branch_oid=branch_oid,
            allowed_branches=allowed_branches,
            is_admin=current_user.is_admin(),
        )

    @staticmethod
    def get_active_allocations_for_officer(
        db: Session,
        current_user: UserContext,
        employee_oid: int,
    ) -> List[AllocatedSiteDetail]:
        """Fetch active allocated sites for an officer after validating user permissions."""
        officer = (
            db.query(Employee)
            .filter(Employee.oid == employee_oid, Employee.active == 1, Employee.DESIGNATION == 19)
            .first()
        )
        if not officer:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Active Field Officer with ID {employee_oid} not found",
            )

        SiteAllocationService._validate_officer_access(current_user, officer)
        return SiteAllocationRepository.get_active_allocations_for_officer(db, employee_oid)

    @staticmethod
    def get_available_sites_for_officer(
        db: Session,
        current_user: UserContext,
        employee_oid: int,
    ) -> List[AvailableSiteDetail]:
        """Fetch unallocated sites within the officer's unified branch scope."""
        officer = (
            db.query(Employee)
            .filter(Employee.oid == employee_oid, Employee.active == 1, Employee.DESIGNATION == 19)
            .first()
        )
        if not officer:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Active Field Officer with ID {employee_oid} not found",
            )

        SiteAllocationService._validate_officer_access(current_user, officer)
        from app.utils.branch_scoping import expand_pune_branch_oids
        branch_oids = expand_pune_branch_oids(officer.BRANCH) or [officer.BRANCH]
        return SiteAllocationRepository.get_available_sites_for_officer(
            db=db, employee_oid=employee_oid, branch_oids=branch_oids
        )

    @staticmethod
    def allocate_sites(
        db: Session,
        current_user: UserContext,
        payload: AllocateSitesRequest,
    ) -> AllocationActionResponse:
        """Allocate sites to an officer under unified branch matching and role access control."""
        # 1. Validate target Field Officer
        officer = (
            db.query(Employee)
            .filter(Employee.oid == payload.employee_oid, Employee.active == 1, Employee.DESIGNATION == 19)
            .first()
        )
        if not officer:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Active Field Officer with ID {payload.employee_oid} not found",
            )

        # 2. Access control on officer
        SiteAllocationService._validate_officer_access(current_user, officer)

        # 3. Retrieve all requested sites
        sites = db.query(Site).filter(Site.oid.in_(payload.site_oids)).all()
        found_site_oids = {s.oid for s in sites}
        missing_oids = set(payload.site_oids) - found_site_oids
        if missing_oids:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Sites with IDs {list(missing_oids)} not found",
            )

        # 4. Branch Matching Rule: every site MUST belong to officer's unified branch scope (e.g. all 3 Pune branches)
        from app.utils.branch_scoping import expand_pune_branch_oids
        officer_allowed_branches = expand_pune_branch_oids(officer.BRANCH) or [officer.BRANCH]
        mismatched_sites = [s for s in sites if s.BRANCH not in officer_allowed_branches]
        if mismatched_sites:
            mismatches = [f"{s.name} (Branch {s.BRANCH})" for s in mismatched_sites]
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Branch matching violation: Sites [{', '.join(mismatches)}] do not belong to Field Officer's authorized branch scope.",
            )

        # 5. Area Manager branch scope verification
        if not current_user.is_admin():
            allowed = current_user.get_authorized_branch_oids() or []
            if not any(b in allowed for b in officer_allowed_branches):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Branch {officer.BRANCH} is not in your authorized branches",
                )

        assigned_by = current_user.user_id
        allocated_count = SiteAllocationRepository.allocate_sites(
            db=db,
            employee_oid=payload.employee_oid,
            site_oids=payload.site_oids,
            branch_oid=officer.BRANCH,
            assigned_by=assigned_by,
            notes=payload.notes,
        )

        return AllocationActionResponse(
            success=True,
            message=f"Successfully allocated {allocated_count} site(s) to {officer.name}.",
            affected_count=allocated_count,
        )

    @staticmethod
    def deallocate_site(
        db: Session,
        current_user: UserContext,
        allocation_oid: int,
        notes: Optional[str] = None,
    ) -> AllocationActionResponse:
        """Deallocate a site, marking it inactive and preserving audit history."""
        ensure_manager_or_admin(current_user, action="deallocate sites")
        allocation = (
            db.query(FieldOfficerSiteAssignment)
            .filter(FieldOfficerSiteAssignment.oid == allocation_oid, FieldOfficerSiteAssignment.is_active == 1)
            .first()
        )
        if not allocation:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Active allocation record with ID {allocation_oid} not found",
            )

        # Validate access to the assigned officer
        officer = db.query(Employee).filter(Employee.oid == allocation.employee_oid).first()
        if officer:
            SiteAllocationService._validate_officer_access(current_user, officer)
        elif not current_user.is_admin():
            allowed = current_user.get_authorized_branch_oids() or []
            if allocation.branch_oid not in allowed:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access denied: Allocation belongs to an unauthorized branch",
                )

        deallocated_by = current_user.user_id
        deallocated_count = SiteAllocationRepository.deallocate_sites(
            db=db,
            allocation_oids=[allocation_oid],
            deallocated_by=deallocated_by,
            notes=notes,
        )

        return AllocationActionResponse(
            success=True,
            message=f"Site assignment successfully deactivated.",
            affected_count=deallocated_count,
        )

    @staticmethod
    def batch_deallocate_sites(
        db: Session,
        current_user: UserContext,
        allocation_oids: List[int],
        notes: Optional[str] = None,
    ) -> AllocationActionResponse:
        """Batch deallocate sites, ensuring all allocations belong to authorized scope."""
        ensure_manager_or_admin(current_user, action="batch deallocate sites")
        allocations = (
            db.query(FieldOfficerSiteAssignment)
            .filter(FieldOfficerSiteAssignment.oid.in_(allocation_oids), FieldOfficerSiteAssignment.is_active == 1)
            .all()
        )
        if not allocations:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No active allocations found matching the provided IDs",
            )

        # Validate scope for each allocation
        for alloc in allocations:
            officer = db.query(Employee).filter(Employee.oid == alloc.employee_oid).first()
            if officer:
                SiteAllocationService._validate_officer_access(current_user, officer)

        deallocated_by = current_user.user_id
        count = SiteAllocationRepository.deallocate_sites(
            db=db,
            allocation_oids=allocation_oids,
            deallocated_by=deallocated_by,
            notes=notes,
        )

        return AllocationActionResponse(
            success=True,
            message=f"Successfully deactivated {count} site allocation(s).",
            affected_count=count,
        )
