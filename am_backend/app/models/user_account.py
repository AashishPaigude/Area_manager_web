from sqlalchemy import Column, BigInteger, String
from app.database.database import Base


class UserAccount(Base):
    __tablename__ = "USER_ACCOUNT"

    oid = Column(BigInteger, primary_key=True, autoincrement=True)
    user_id = Column(String(45), nullable=True)
    user_name = Column(String(150), nullable=True)
    email = Column(String(45), nullable=True)
    app_role = Column(String(45), nullable=True)

