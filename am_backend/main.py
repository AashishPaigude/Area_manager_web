from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional
from fastapi import FastAPI, Depends, Header, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from sqlalchemy.sql import text
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.core.logging import setup_logging, logger
from app.core.exceptions import register_exception_handlers
from app.core.security import PUBLIC_UPLOAD_ASSETS
from app.dependencies.auth import authorize_upload_path_access, resolve_authenticated_media_user
from app.dependencies.database import get_db
from app.api.v1 import api_router
from app.api.v1.patrol_reports import router as patrol_reports_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup logic
    setup_logging()
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    logger.info("Initializing Area Manager Backend...")
    yield
    # Shutdown logic
    logger.info("Shutting down Area Manager Backend...")


app = FastAPI(
    title=settings.APP_NAME,
    description="FastAPI Backend for the Area Manager Application",
    version="1.0.0",
    lifespan=lifespan,
    debug=(settings.ENVIRONMENT == "development")
)

# Set debug property in app.extra so exception handlers can dynamically adapt formatting
app.extra["debug"] = (settings.ENVIRONMENT == "development")

# Configure CORS:
# In production, strictly allow only explicitly configured ALLOWED_ORIGINS.
# Local/LAN regex is permitted only in development or staging environments.
cors_origin_regex = (
    r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$"
    if settings.ENVIRONMENT in ("development", "staging")
    else None
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=cors_origin_regex,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With", "X-Outbox-Worker-Key"],
)

# Register centralized exception handlers
register_exception_handlers(app)

# Include v1 API routes (support both /api/v1 for Web and /v1 for Mobile)
app.include_router(api_router, prefix="/api/v1")
app.include_router(api_router, prefix="/v1")

# Include patrol report routes once (defines /patrol/* and /api/v1/patrol/*, /assessments/* and /api/v1/assessments/*)
app.include_router(patrol_reports_router)


@app.get("/")
def read_root():
    return {
        "message": "Area Manager Backend Running"
    }


@app.get("/uploads/{file_path:path}")
async def serve_upload(
    file_path: str,
    token: Optional[str] = Query(None, description="Optional path-scoped media JWT"),
    authorization: Optional[str] = Header(None, alias="Authorization"),
    db: Session = Depends(get_db),
):
    """Serve uploaded files with authentication, branch/ownership authorization, and path traversal protection."""
    base_dir = Path(settings.UPLOAD_DIR).resolve()
    try:
        target = (base_dir / file_path).resolve()
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid media file path.")

    if not target.is_relative_to(base_dir) or target == base_dir:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    relative_path = target.relative_to(base_dir).as_posix()

    if relative_path not in PUBLIC_UPLOAD_ASSETS:
        current_user = resolve_authenticated_media_user(
            db=db,
            relative_path=relative_path,
            authorization=authorization,
            media_token=token,
        )
        authorize_upload_path_access(db=db, current_user=current_user, relative_path=relative_path)

    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Requested media file not found.")

    return FileResponse(target)


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    """
    Checks database connection health dynamically.
    """
    try:
        db.execute(text("SELECT 1"))
        return {"status": "healthy"}
    except Exception as e:
        logger.error(f"Root health check failed: database connection error: {e}")
        return JSONResponse(
            status_code=503,
            content={"status": "unhealthy"}
        )
