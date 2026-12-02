from sqlalchemy import Column, BigInteger, String, SmallInteger, DateTime, ForeignKey, func, text
from sqlalchemy.orm import relationship
from app.database.database import Base


class FieldOfficerSiteAssignment(Base):
    __tablename__ = "FIELD_OFFICER_SITE_ASSIGNMENT"

    oid = Column(BigInteger, primary_key=True, autoincrement=True)
    employee_oid = Column(BigInteger, ForeignKey("EMPLOYEE.oid"), nullable=False, index=True)
    site_oid = Column(BigInteger, ForeignKey("SITE.oid"), nullable=False, index=True)
    branch_oid = Column(BigInteger, ForeignKey("BRANCH.oid"), nullable=False, index=True)
    is_active = Column(SmallInteger, default=1, nullable=False, index=True)

    assigned_by = Column(String(45), nullable=False)
    assigned_at = Column(DateTime, server_default=func.now(), nullable=False)
    deallocated_by = Column(String(45), nullable=True)
    deallocated_at = Column(DateTime, nullable=True)
    notes = Column(String(255), nullable=True)

    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime,
        server_default=text("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"),
        nullable=False,
    )

    # Relationships
    employee = relationship("Employee", foreign_keys=[employee_oid], lazy="joined")
    site = relationship("Site", foreign_keys=[site_oid], lazy="joined")
    branch = relationship("Branch", foreign_keys=[branch_oid], lazy="joined")
