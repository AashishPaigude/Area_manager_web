from sqlalchemy import Column, Integer, Text, String
from app.database.database import Base


class PatrolQuestion(Base):
    """Authoritative SQLAlchemy mapping for legacy & master PATROL_QUESTIONS table."""

    __tablename__ = "PATROL_QUESTIONS"

    oid = Column(Integer, primary_key=True, autoincrement=True, index=True)
    text = Column(Text, nullable=True)
    response_type = Column(String(50), nullable=True)
    industry = Column(String(100), nullable=True)
    category = Column(String(100), nullable=True)
    options = Column(Text, nullable=True)

