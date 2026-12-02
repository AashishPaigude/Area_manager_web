from datetime import datetime, timedelta, timezone
import hmac
import logging
from pathlib import PurePosixPath
import secrets
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlsplit

import bcrypt
import jwt
from fastapi import HTTPException, status

from app.config.settings import settings
from app.enums.role_type import RoleType
from app.schemas.user_context import UserContext

logger = logging.getLogger(__name__)
_DEV_EPHEMERAL_JWT_SECRET: Optional[str] = None
ACCESS_TOKEN_TYPE = "access"
MEDIA_TOKEN_TYPE = "media"
PUBLIC_UPLOAD_ASSETS = frozenset({"eagle_logo.png", "udf_logo.png", "vigilo_logo.png"})


def get_jwt_secret() -> str:
    """Return the configured JWT signing key, or an ephemeral random key in development only."""
    global _DEV_EPHEMERAL_JWT_SECRET
    secret = (settings.JWT_SECRET_KEY or "").strip()
    if secret:
        return secret

    if settings.ENVIRONMENT == "development":
        if _DEV_EPHEMERAL_JWT_SECRET is None:
            _DEV_EPHEMERAL_JWT_SECRET = secrets.token_urlsafe(48)
            logger.warning(
                "JWT_SECRET_KEY is not set in development environment; generated an ephemeral in-memory signing key."
            )
        return _DEV_EPHEMERAL_JWT_SECRET

    logger.error("JWT_SECRET_KEY is not configured in environment '%s'.", settings.ENVIRONMENT)
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Unable to complete sign-in right now. Please try again later.",
    )


def create_access_token(user_context: UserContext) -> str:
    """Create a signed HS256 JWT containing user identity and expiration."""
    secret = get_jwt_secret()
    now = datetime.now(timezone.utc)
    expire_minutes = max(5, int(settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES or 480))
    exp = now + timedelta(minutes=expire_minutes)
    role_val = (
        user_context.app_role.value
        if hasattr(user_context.app_role, "value")
        else str(user_context.app_role)
    )
    payload: Dict[str, Any] = {
        "typ": ACCESS_TOKEN_TYPE,
        "sub": str(user_context.user_id),
        "uid": int(user_context.user_account_oid),
        "role": role_val,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return jwt.encode(payload, secret, algorithm=settings.JWT_ALGORITHM or "HS256")


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and cryptographically verify an HS256 JWT session token."""
    secret = get_jwt_secret()
    try:
        payload = jwt.decode(
            token,
            secret,
            algorithms=[settings.JWT_ALGORITHM or "HS256"],
            options={"require": ["exp", "sub"]},
        )
        if payload.get("typ") == MEDIA_TOKEN_TYPE:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Media URL tokens cannot be used for API authentication",
            )
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        )


def normalize_upload_relative_path(raw_path: str) -> str:
    """Normalize an upload path/URL to its relative posix path inside UPLOAD_DIR."""
    cleaned = urlsplit(str(raw_path or "").strip()).path.replace("\\", "/")
    while cleaned.startswith("/"):
        cleaned = cleaned[1:]
    if cleaned.startswith("uploads/"):
        cleaned = cleaned[len("uploads/"):]
    return str(PurePosixPath(cleaned)).lstrip("/")


def create_media_token(
    user_context: UserContext,
    upload_path: str,
    expires_minutes: int = 60,
) -> str:
    """Create a short-lived, path-scoped HS256 JWT for authenticated media viewing."""
    secret = get_jwt_secret()
    now = datetime.now(timezone.utc)
    exp = now + timedelta(minutes=max(1, expires_minutes))
    rel_path = normalize_upload_relative_path(upload_path)
    role_val = (
        user_context.app_role.value
        if hasattr(user_context.app_role, "value")
        else str(user_context.app_role)
    )
    payload: Dict[str, Any] = {
        "typ": MEDIA_TOKEN_TYPE,
        "sub": str(user_context.user_id),
        "uid": int(user_context.user_account_oid),
        "role": role_val,
        "path": rel_path,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return jwt.encode(payload, secret, algorithm=settings.JWT_ALGORITHM or "HS256")


def decode_media_token(token: str, expected_relative_path: str) -> Dict[str, Any]:
    """Verify an expiring path-scoped media JWT token for /uploads access."""
    secret = get_jwt_secret()
    try:
        payload = jwt.decode(
            token,
            secret,
            algorithms=[settings.JWT_ALGORITHM or "HS256"],
            options={"require": ["exp", "sub", "typ", "path"]},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Media access token has expired",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid media access token",
        )

    if payload.get("typ") != MEDIA_TOKEN_TYPE:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type for media delivery",
        )

    expected_norm = normalize_upload_relative_path(expected_relative_path)
    token_path = normalize_upload_relative_path(str(payload.get("path") or ""))
    if not expected_norm or not hmac.compare_digest(token_path, expected_norm):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: media token does not match requested file",
        )
    return payload


def sign_upload_url(url_or_path: Optional[str], user_context: UserContext) -> Optional[str]:
    """Attach a path-scoped expiring media token to local /uploads/... URLs."""
    if not url_or_path or not isinstance(url_or_path, str):
        return url_or_path
    trimmed = url_or_path.strip()
    if not trimmed:
        return url_or_path
    parsed = urlsplit(trimmed)
    if parsed.scheme in ("http", "https", "data"):
        return trimmed
    clean_path = parsed.path
    if not (clean_path.startswith("/uploads/") or clean_path.startswith("uploads/")):
        return trimmed
    rel_path = normalize_upload_relative_path(clean_path)
    if not rel_path or rel_path in PUBLIC_UPLOAD_ASSETS:
        return f"/uploads/{rel_path}" if rel_path else trimmed
    token = create_media_token(user_context, rel_path)
    return f"/uploads/{rel_path}?token={token}"


def sign_upload_list(items: Any, user_context: UserContext) -> Any:
    """Sign any local /uploads/... strings in a list while preserving other items."""
    if not isinstance(items, list):
        return items
    return [
        sign_upload_url(item, user_context) if isinstance(item, str) else item
        for item in items
    ]


def is_bcrypt_hash(value: str) -> bool:
    """Return True if stored credential string is a bcrypt hash."""
    if not value or not isinstance(value, str):
        return False
    return value.startswith(("$2a$", "$2b$", "$2y$")) and len(value) >= 59


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    hashed = bcrypt.hashpw(plain_password.encode("utf-8"), bcrypt.gensalt())
    return hashed.decode("utf-8")


def verify_password(plain_password: str, stored_password: str) -> Tuple[bool, bool]:
    """
    Verify password against stored credential.
    Returns (is_valid, needs_rehash).
    Supports bcrypt hashes as primary, and legacy plaintext transition without schema change.
    """
    if not plain_password or not stored_password:
        return False, False

    if is_bcrypt_hash(stored_password):
        try:
            ok = bcrypt.checkpw(
                plain_password.encode("utf-8"),
                stored_password.encode("utf-8"),
            )
            return ok, False
        except ValueError:
            return False, False

    # Legacy plaintext transition check using constant-time comparison
    exact_ok = hmac.compare_digest(
        plain_password.encode("utf-8"),
        stored_password.encode("utf-8"),
    )
    trimmed_ok = hmac.compare_digest(
        plain_password.strip().encode("utf-8"),
        stored_password.strip().encode("utf-8"),
    )
    if exact_ok or trimmed_ok:
        return True, True
    return False, False


def is_manager_or_admin(user: UserContext) -> bool:
    """Return True if user holds Admin, Area Manager, or Manager role (not Field Officer)."""
    if user.is_admin():
        return True
    role_val = (
        user.app_role.value
        if hasattr(user.app_role, "value")
        else str(user.app_role)
    ).strip().lower()
    if role_val == RoleType.FIELD_OFFICER.value:
        return False
    return role_val in {
        RoleType.AREA_MANAGER.value.lower(),
        RoleType.MANAGER.value.lower(),
        "area_manager",
        "qrda_areamanager",
        "manager",
    }


def ensure_manager_or_admin(user: UserContext, action: str = "perform this operation") -> None:
    """Raise HTTP 403 Forbidden if a Field Officer or unauthorized role attempts a management operation."""
    if not is_manager_or_admin(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied: Field Officers are not authorized to {action}.",
        )
