from datetime import datetime
from collections import defaultdict
from typing import List, Optional, Dict, Any, Union
from sqlalchemy.orm import Session
from sqlalchemy import func, or_, and_, text

from app.models.employee import Employee
from app.models.site import Site
from app.models.branch import Branch
from app.models.client import Client
from app.models.field_officer_site_assignment import FieldOfficerSiteAssignment
from app.schemas.site_allocation import (
    OfficerAllocationSummary,
    AllocatedSiteDetail,
    AvailableSiteDetail,
    AssignedOfficerBadge,
    SiteAllocationRecord,
)


class SiteAllocationRepository:

    @staticmethod
    def get_officers_summary(
        db: Session,
        branch_oid: Optional[int] = None,
        allowed_branches: Optional[List[int]] = None,
        area_manager_oid: Optional[int] = None,
        is_admin: bool = False,
    ) -> List[OfficerAllocationSummary]:
        """Fetch eligible active Field Officers with their active allocated site counts."""
        # Base query: active Field Officers
        query = (
            db.query(
                Employee.oid.label("employee_oid"),
                Employee.emp_code,
                Employee.name,
                Employee.BRANCH.label("branch_oid"),
                Branch.name.label("branch_name"),
                Employee.AREA_MANAGER_OID.label("area_manager_oid"),
                func.count(FieldOfficerSiteAssignment.oid).label("active_sites_count"),
            )
            .outerjoin(Branch, Employee.BRANCH == Branch.oid)
            .outerjoin(
                FieldOfficerSiteAssignment,
                and_(
                    FieldOfficerSiteAssignment.employee_oid == Employee.oid,
                    FieldOfficerSiteAssignment.is_active == 1,
                ),
            )
            .filter(Employee.active == 1, Employee.DESIGNATION == 19)
        )

        # Scoping logic
        if not is_admin:
            conditions = []
            if allowed_branches:
                conditions.append(
                    and_(
                        Employee.BRANCH.in_(allowed_branches),
                        or_(
                            Employee.AREA_MANAGER_OID.is_(None),
                            Employee.AREA_MANAGER_OID == area_manager_oid,
                        ),
                    )
                )
            elif area_manager_oid is not None:
                conditions.append(Employee.AREA_MANAGER_OID == area_manager_oid)

            if conditions:
                query = query.filter(or_(*conditions))
            else:
                return []

        # Optional branch filter
        if branch_oid is not None:
            from app.utils.branch_scoping import expand_pune_branch_oids
            expanded = expand_pune_branch_oids(branch_oid)
            if expanded:
                query = query.filter(Employee.BRANCH.in_(expanded))
            else:
                query = query.filter(Employee.BRANCH == branch_oid)

        query = (
            query.group_by(
                Employee.oid,
                Employee.emp_code,
                Employee.name,
                Employee.BRANCH,
                Branch.name,
                Employee.AREA_MANAGER_OID,
            )
            .order_by(Employee.name.asc())
        )

        rows = query.all()
        return [
            OfficerAllocationSummary(
                employee_oid=r.employee_oid,
                emp_code=r.emp_code or f"EMP{r.employee_oid}",
                name=r.name,
                branch_oid=r.branch_oid,
                branch_name=r.branch_name or "—",
                area_manager_oid=r.area_manager_oid,
                is_dedicated=r.area_manager_oid is not None,
                active_sites_count=r.active_sites_count,
            )
            for r in rows
        ]

    @staticmethod
    def get_active_allocations_for_officer(
        db: Session, employee_oid: int
    ) -> List[AllocatedSiteDetail]:
        """Fetch all active allocated sites for a given officer, including co-assigned officers."""
        rows = (
            db.query(
                FieldOfficerSiteAssignment.oid.label("allocation_oid"),
                FieldOfficerSiteAssignment.site_oid,
                Site.name.label("site_name"),
                Site.short_name,
                Site.unit_code,
                FieldOfficerSiteAssignment.branch_oid,
                Branch.name.label("branch_name"),
                Site.CLIENTT.label("client_oid"),
                Client.name.label("client_name"),
                FieldOfficerSiteAssignment.assigned_by,
                FieldOfficerSiteAssignment.assigned_at,
                FieldOfficerSiteAssignment.notes,
            )
            .join(Site, FieldOfficerSiteAssignment.site_oid == Site.oid)
            .outerjoin(Branch, FieldOfficerSiteAssignment.branch_oid == Branch.oid)
            .outerjoin(Client, Site.CLIENTT == Client.oid)
            .filter(
                FieldOfficerSiteAssignment.employee_oid == employee_oid,
                FieldOfficerSiteAssignment.is_active == 1,
            )
            .order_by(Client.name.asc(), Site.name.asc())
            .all()
        )

        site_oids = [r.site_oid for r in rows]
        assignments_by_site = defaultdict(list)
        if site_oids:
            co_assignments = (
                db.query(
                    FieldOfficerSiteAssignment.site_oid,
                    FieldOfficerSiteAssignment.employee_oid,
                    Employee.name,
                    Employee.emp_code,
                    FieldOfficerSiteAssignment.oid.label("allocation_oid"),
                    FieldOfficerSiteAssignment.assigned_at,
                    FieldOfficerSiteAssignment.assigned_by,
                )
                .join(Employee, FieldOfficerSiteAssignment.employee_oid == Employee.oid)
                .filter(
                    FieldOfficerSiteAssignment.site_oid.in_(site_oids),
                    FieldOfficerSiteAssignment.is_active == 1,
                )
                .all()
            )
            for a in co_assignments:
                assignments_by_site[a.site_oid].append(
                    AssignedOfficerBadge(
                        employee_oid=a.employee_oid,
                        name=a.name,
                        emp_code=a.emp_code or f"EMP{a.employee_oid}",
                        allocation_oid=a.allocation_oid,
                        assigned_at=a.assigned_at,
                        assigned_by=a.assigned_by,
                    )
                )

        return [
            AllocatedSiteDetail(
                allocation_oid=r.allocation_oid,
                site_oid=r.site_oid,
                site_name=r.site_name,
                short_name=r.short_name,
                unit_code=r.unit_code,
                branch_oid=r.branch_oid,
                branch_name=r.branch_name or "—",
                client_oid=r.client_oid,
                client_name=r.client_name or "General",
                assigned_by=r.assigned_by,
                assigned_at=r.assigned_at,
                notes=r.notes,
                co_assigned_officers=[
                    o for o in assignments_by_site.get(r.site_oid, []) if o.employee_oid != employee_oid
                ],
            )
            for r in rows
        ]

    @staticmethod
    def get_available_sites_for_officer(
        db: Session, employee_oid: int, branch_oids: Union[int, List[int]]
    ) -> List[AvailableSiteDetail]:
        """Fetch sites within officer's branches that are not yet assigned to this officer, showing other assigned officers."""
        if isinstance(branch_oids, int):
            branch_target = [branch_oids]
        else:
            branch_target = list(branch_oids)

        # Subquery: sites already actively allocated to this officer
        subquery = (
            db.query(FieldOfficerSiteAssignment.site_oid)
            .filter(
                FieldOfficerSiteAssignment.employee_oid == employee_oid,
                FieldOfficerSiteAssignment.is_active == 1,
            )
            .scalar_subquery()
        )

        rows = (
            db.query(
                Site.oid.label("site_oid"),
                Site.name.label("site_name"),
                Site.short_name,
                Site.unit_code,
                Site.BRANCH.label("branch_oid"),
                Branch.name.label("branch_name"),
                Site.CLIENTT.label("client_oid"),
                Client.name.label("client_name"),
            )
            .outerjoin(Branch, Site.BRANCH == Branch.oid)
            .outerjoin(Client, Site.CLIENTT == Client.oid)
            .filter(
                Site.BRANCH.in_(branch_target),
                Site.oid.notin_(subquery),
            )
            .order_by(Client.name.asc(), Site.name.asc())
            .all()
        )

        site_oids = [r.site_oid for r in rows]
        assignments_by_site = defaultdict(list)
        if site_oids:
            active_assignments = (
                db.query(
                    FieldOfficerSiteAssignment.site_oid,
                    FieldOfficerSiteAssignment.employee_oid,
                    Employee.name,
                    Employee.emp_code,
                    FieldOfficerSiteAssignment.oid.label("allocation_oid"),
                    FieldOfficerSiteAssignment.assigned_at,
                    FieldOfficerSiteAssignment.assigned_by,
                )
                .join(Employee, FieldOfficerSiteAssignment.employee_oid == Employee.oid)
                .filter(
                    FieldOfficerSiteAssignment.site_oid.in_(site_oids),
                    FieldOfficerSiteAssignment.is_active == 1,
                )
                .all()
            )
            for a in active_assignments:
                assignments_by_site[a.site_oid].append(
                    AssignedOfficerBadge(
                        employee_oid=a.employee_oid,
                        name=a.name,
                        emp_code=a.emp_code or f"EMP{a.employee_oid}",
                        allocation_oid=a.allocation_oid,
                        assigned_at=a.assigned_at,
                        assigned_by=a.assigned_by,
                    )
                )

        return [
            AvailableSiteDetail(
                site_oid=r.site_oid,
                site_name=r.site_name,
                short_name=r.short_name,
                unit_code=r.unit_code,
                branch_oid=r.branch_oid,
                branch_name=r.branch_name or "—",
                client_oid=r.client_oid,
                client_name=r.client_name or "General",
                assigned_officers=assignments_by_site.get(r.site_oid, []),
            )
            for r in rows
        ]

    @staticmethod
    def get_sites_summary(
        db: Session,
        branch_oid: Optional[int] = None,
        allowed_branches: Optional[List[int]] = None,
        is_admin: bool = False,
    ) -> List[SiteAllocationRecord]:
        """Fetch all operational sites with their actively assigned Field Officers."""
        query = (
            db.query(
                Site.oid.label("site_oid"),
                Site.name.label("site_name"),
                Site.short_name,
                Site.unit_code,
                Site.BRANCH.label("branch_oid"),
                Branch.name.label("branch_name"),
                Site.CLIENTT.label("client_oid"),
                Client.name.label("client_name"),
            )
            .outerjoin(Branch, Site.BRANCH == Branch.oid)
            .outerjoin(Client, Site.CLIENTT == Client.oid)
        )

        if not is_admin:
            if allowed_branches:
                query = query.filter(Site.BRANCH.in_(allowed_branches))
            else:
                return []

        if branch_oid is not None:
            from app.utils.branch_scoping import expand_pune_branch_oids
            expanded = expand_pune_branch_oids(branch_oid)
            if expanded:
                query = query.filter(Site.BRANCH.in_(expanded))
            else:
                query = query.filter(Site.BRANCH == branch_oid)

        rows = query.order_by(Client.name.asc(), Site.name.asc()).all()
        if not rows:
            return []

        site_oids = [r.site_oid for r in rows]
        active_assignments = (
            db.query(
                FieldOfficerSiteAssignment.site_oid,
                FieldOfficerSiteAssignment.employee_oid,
                Employee.name,
                Employee.emp_code,
                FieldOfficerSiteAssignment.oid.label("allocation_oid"),
                FieldOfficerSiteAssignment.assigned_at,
                FieldOfficerSiteAssignment.assigned_by,
            )
            .join(Employee, FieldOfficerSiteAssignment.employee_oid == Employee.oid)
            .filter(
                FieldOfficerSiteAssignment.site_oid.in_(site_oids),
                FieldOfficerSiteAssignment.is_active == 1,
            )
            .all()
        )

        assignments_by_site = defaultdict(list)
        for a in active_assignments:
            assignments_by_site[a.site_oid].append(
                AssignedOfficerBadge(
                    employee_oid=a.employee_oid,
                    name=a.name,
                    emp_code=a.emp_code or f"EMP{a.employee_oid}",
                    allocation_oid=a.allocation_oid,
                    assigned_at=a.assigned_at,
                    assigned_by=a.assigned_by,
                )
            )

        records = []
        for r in rows:
            officers = assignments_by_site.get(r.site_oid, [])
            records.append(
                SiteAllocationRecord(
                    site_oid=r.site_oid,
                    site_name=r.site_name,
                    short_name=r.short_name,
                    unit_code=r.unit_code,
                    branch_oid=r.branch_oid,
                    branch_name=r.branch_name or "—",
                    client_oid=r.client_oid,
                    client_name=r.client_name or "General",
                    assigned_officers=officers,
                    total_officers=len(officers),
                )
            )
        return records

    @staticmethod
    def allocate_sites(
        db: Session,
        employee_oid: int,
        site_oids: List[int],
        branch_oid: int,
        assigned_by: str,
        notes: Optional[str] = None,
    ) -> int:
        """Create new active allocations for an officer. Skip already active pairs."""
        existing_rows = (
            db.query(FieldOfficerSiteAssignment.site_oid)
            .filter(
                FieldOfficerSiteAssignment.employee_oid == employee_oid,
                FieldOfficerSiteAssignment.site_oid.in_(site_oids),
                FieldOfficerSiteAssignment.is_active == 1,
            )
            .all()
        )
        existing_active = {r[0] for r in existing_rows}

        new_sites = [s_id for s_id in site_oids if s_id not in existing_active]
        if not new_sites:
            return 0

        # Look up actual branch for each site
        site_branches = {
            s.oid: s.BRANCH
            for s in db.query(Site.oid, Site.BRANCH).filter(Site.oid.in_(new_sites)).all()
        }

        now = datetime.now()
        for s_id in new_sites:
            assignment = FieldOfficerSiteAssignment(
                employee_oid=employee_oid,
                site_oid=s_id,
                branch_oid=site_branches.get(s_id, branch_oid),
                is_active=1,
                assigned_by=assigned_by,
                assigned_at=now,
                notes=notes,
            )
            db.add(assignment)

        db.commit()
        return len(new_sites)

    @staticmethod
    def deallocate_sites(
        db: Session,
        allocation_oids: List[int],
        deallocated_by: str,
        notes: Optional[str] = None,
    ) -> int:
        """Mark allocations as inactive and preserve deallocation metadata."""
        records = (
            db.query(FieldOfficerSiteAssignment)
            .filter(
                FieldOfficerSiteAssignment.oid.in_(allocation_oids),
                FieldOfficerSiteAssignment.is_active == 1,
            )
            .all()
        )

        if not records:
            return 0

        now = datetime.now()
        for r in records:
            r.is_active = 0
            r.deallocated_by = deallocated_by
            r.deallocated_at = now
            if notes:
                r.notes = f"{r.notes} | Deallocation: {notes}" if r.notes else notes

        db.commit()
        return len(records)
