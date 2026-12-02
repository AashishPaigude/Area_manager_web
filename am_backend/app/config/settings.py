import os
from typing import Optional
from urllib.parse import quote_plus
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import model_validator

def _resolve_env_file() -> str:
    env_target = os.getenv("ENV_FILE")
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    if env_target:
        if not os.path.isabs(env_target):
            candidate = os.path.join(base_dir, env_target)
            if os.path.exists(candidate):
                return candidate
        return env_target
    app_env = os.getenv("APP_ENV") or os.getenv("ENVIRONMENT")
    if app_env == "staging":
        staging_file = os.path.join(base_dir, ".env.staging")
        if os.path.exists(staging_file):
            return staging_file
        return ".env.staging"
    prod_file = os.path.join(base_dir, ".env")
    if os.path.exists(prod_file):
        return prod_file
    return ".env"

class Settings(BaseSettings):
    # Application configuration
    APP_NAME: str = "Area Manager API"
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"

    # Database configuration (injected via .env or system environment variables)
    DB_HOST: str = "localhost"
    DB_PORT: int = 3306
    DB_USER: str = "root"
    DB_PASSWORD: str = ""
    DB_NAME: str = "qr_digital_attendance"

    # CORS settings
    ALLOWED_ORIGINS: str = "http://localhost:8084,http://127.0.0.1:8084,http://localhost:8080,http://localhost:5173,http://localhost:3000,http://127.0.0.1:8080"

    # Authentication & Security (supplied via .env / environment variables)
    JWT_SECRET_KEY: Optional[str] = None
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    OUTBOX_WORKER_KEY: Optional[str] = None

    # Persistent Upload Directory
    UPLOAD_DIR: str = "uploads"

    model_config = SettingsConfigDict(
        env_file=_resolve_env_file(),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )

    @model_validator(mode="after")
    def validate_production_isolation(self) -> "Settings":
        """
        Enforce strict isolation between staging and production environments.
        Prevents staging mode from silently connecting to production RDS or production DB.
        Also enforces required security configuration in production.
        """
        if self.ENVIRONMENT == "staging":
            if "rds.amazonaws.com" in self.DB_HOST.lower():
                raise RuntimeError(
                    f"CRITICAL PRODUCTION VIOLATION: Staging environment cannot use production RDS host: {self.DB_HOST}"
                )
            if self.DB_NAME == "qr_digital_attendance":
                raise RuntimeError(
                    "CRITICAL PRODUCTION VIOLATION: Staging environment cannot use production DB_NAME 'qr_digital_attendance'! Expected staging database (e.g. 'qrda_staging')."
                )
        if self.ENVIRONMENT == "production":
            if not self.JWT_SECRET_KEY or len(self.JWT_SECRET_KEY.strip()) < 32:
                raise RuntimeError(
                    "CRITICAL SECURITY VIOLATION: JWT_SECRET_KEY (min 32 chars) must be configured in production environment."
                )
        return self

    @property
    def database_url(self) -> str:
        safe_user = quote_plus(self.DB_USER or "")
        safe_password = quote_plus(self.DB_PASSWORD or "")
        return f"mysql+pymysql://{safe_user}:{safe_password}@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}"

    @property
    def cors_origins(self) -> list[str]:
        if not self.ALLOWED_ORIGINS:
            return []
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",") if origin.strip()]

# Global settings instance
settings = Settings()

