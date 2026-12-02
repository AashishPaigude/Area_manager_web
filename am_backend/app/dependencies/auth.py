import hmac
import logging
from typing import Optional
from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.core.security import (
    decode_access_token,
    decode_media_token,
    ensure_manager_or_admin,
)
from app.dependencies.database import get_db
from app.enums.role_type import RoleType
from app.schemas.user_context import UserContext
from app.services.user_service import UserService

logger = logging.getLogger(__name__)


def get_current_user_context(
    authorization: Optional[str] = Header(None, alias="Authorization"),
    x_user_id: Optional[str] = Header(None, alias="X-User-ID"),
    db: Session = Depends(get_db),
) -> UserContext:
    """FastAPI Security Dependency to resolve the current user identity & branch context.

    Security Rules:
    - Requires a valid, cryptographically signed HS256 Bearer JWT.
    - Signature verification and expiration ('exp', 'sub') are strictly enforced.
    - Unsigned tokens (token_<user_id>), raw user IDs, and X-User-ID header fallbacks are rejected.
    """
    _ = x_user_id  # Explicitly ignored; never trusted for authentication

    if not authorization or not authorization.strip().startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authentication credentials (expected 'Authorization: Bearer <jwt>')",
        )

    token = authorization.strip()[7:].strip()
    if not token or token.count(".") != 2:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token format (signed JWT required)",
        )

    payload = decode_access_token(token)
    clean_user_id = str(payload.get("sub") or "").strip()
    if not clean_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token missing subject identity",
        )

    try:
        return UserService.get_user_context_by_user_id(db, clean_user_id)
    except HTTPException as e:
        if e.status_code == status.HTTP_404_NOT_FOUND:
            logger.warning("Authentication request failed: token subject not found.")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication credentials",
            )
        raise e


def require_manager_or_admin_context(
    current_user: UserContext = Depends(get_current_user_context),
) -> UserContext:
    """Restrict access to Area Managers, Managers, and Administrators (denies Field Officers)."""
    ensure_manager_or_admin(current_user, action="access management endpoints")
    return current_user


def require_outbox_worker_or_admin(
    x_outbox_worker_key: Optional[str] = Header(None, alias="X-Outbox-Worker-Key"),
    authorization: Optional[str] = Header(None, alias="Authorization"),
    db: Session = Depends(get_db),
) -> str:
    """
    Authenticate notification outbox worker operations.
    Accepts either:
    1) Dedicated X-Outbox-Worker-Key matching configured settings.OUTBOX_WORKER_KEY, OR
    2) Valid Admin JWT Bearer token.
    """
    configured_key = (settings.OUTBOX_WORKER_KEY or "").strip()
    if x_outbox_worker_key and configured_key:
        if hmac.compare_digest(x_outbox_worker_key.strip(), configured_key):
            return "outbox_worker"
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid outbox worker key",
        )

    if authorization and authorization.strip().startswith("Bearer "):
        user_ctx = get_current_user_context(authorization=authorization, db=db)
        if not user_ctx.is_admin():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Outbox worker operations require Admin or dedicated worker credentials",
            )
        return f"admin:{user_ctx.user_id}"

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required for notification outbox operations",
    )


def resolve_authenticated_media_user(
    db: Session,
    relative_path: str,
    authorization: Optional[str] = None,
    media_token: Optional[str] = None,
) -> UserContext:
    """Authenticate a request to protected media using a Bearer JWT or path-scoped media token."""
    if authorization and authorization.strip().startswith("Bearer "):
        return get_current_user_context(authorization=authorization, db=db)

    if media_token and media_token.strip():
        payload = decode_media_token(media_token.strip(), relative_path)
        clean_user_id = str(payload.get("sub") or "").strip()
        if not clean_user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Media token missing subject identity",
            )
        try:
            return UserService.get_user_context_by_user_id(db, clean_user_id)
        except HTTPException as exc:
            if exc.status_code == status.HTTP_404_NOT_FOUND:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid media authentication credentials",
                )
            raise exc

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required to access protected media",
    )


def authorize_tour_visit_media_access(
    db: Session,
    current_user: UserContext,
    visit_oid: int,
) -> None:
    """Enforce branch and officer-ownership access rules for a tour visit's media."""
    from app.repositories.field_officer_tour_repository import FieldOfficerTourRepository
    from app.services.field_officer_tour_service import FieldOfficerTourService

    visit = FieldOfficerTourRepository.get_visit_by_oid(db, visit_oid)
    if not visit:
        if current_user.is_admin():
            return
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tour visit media record not found.",
        )

    FieldOfficerTourService.validate_user_branch_access(current_user, visit.branch_oid)

    role_val = (
        current_user.app_role.value
        if hasattr(current_user.app_role, "value")
        else str(current_user.app_role)
    ).strip().lower()
    if role_val == RoleType.FIELD_OFFICER.value:
        officer_oid = FieldOfficerTourService.resolve_authenticated_officer_oid(db, current_user)
        if visit.officer_oid != officer_oid:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You are not authorized to access another officer's tour evidence.",
            )


def authorize_upload_path_access(
    db: Session,
    current_user: UserContext,
    relative_path: str,
) -> None:
    """Enforce branch and ownership authorization for protected upload paths."""
    parts = [p for p in relative_path.split("/") if p]
    if len(parts) >= 2 and parts[0] == "tours":
        try:
            visit_oid = int(parts[1])
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: Invalid tour evidence path.",
            )
        authorize_tour_visit_media_access(db, current_user, visit_oid)
