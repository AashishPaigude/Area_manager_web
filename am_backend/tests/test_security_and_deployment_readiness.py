import io
import os
import sys
import tempfile
import unittest
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import jwt
from fastapi.testclient import TestClient

# Strictly isolate tests from any local .env or production RDS database
os.environ["ENVIRONMENT"] = "test"
os.environ["ENV_FILE"] = "__nonexistent_test_env__"
os.environ["DB_HOST"] = "127.0.0.1"
os.environ["DB_PORT"] = "3306"
os.environ["DB_USER"] = "test_user"
os.environ["DB_PASSWORD"] = "p@ss#word:123/?"
os.environ["DB_NAME"] = "test_offline_db"
os.environ["JWT_SECRET_KEY"] = "offline-test-jwt-secret-key-minimum-32-chars"
os.environ["OUTBOX_WORKER_KEY"] = "offline-test-outbox-worker-key"
os.environ["ALLOWED_ORIGINS"] = "https://vigilo.example.com"

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from main import app  # noqa: E402
from app.config.settings import Settings, settings  # noqa: E402
from app.core.security import (  # noqa: E402
    create_access_token,
    create_media_token,
    decode_access_token,
    hash_password,
    sign_upload_url,
    verify_password,
)
from app.dependencies.database import get_db  # noqa: E402
from app.enums.role_type import RoleType  # noqa: E402
from app.schemas.user_context import UserContext  # noqa: E402


ADMIN_CTX = UserContext(
    user_account_oid=1,
    user_id="D001",
    name="Director Admin",
    app_role=RoleType.ADMIN,
    branch_oid=None,
    allocated_branch_oids=[],
)

AM_DELHI_CTX = UserContext(
    user_account_oid=10,
    user_id="ED-001",
    name="Delhi Area Manager",
    app_role=RoleType.AREA_MANAGER,
    branch_oid=8,
    branch_name="Delhi",
    area_manager_oid=50,
    staff_oid=100,
    allocated_branch_oids=[8],
)

FIELD_OFFICER_CTX = UserContext(
    user_account_oid=20,
    user_id="EMP009",
    name="Field Officer Nine",
    app_role=RoleType.FIELD_OFFICER,
    branch_oid=8,
    branch_name="Delhi",
    staff_oid=200,
    allocated_branch_oids=[8],
)


def _mock_user_lookup(_db, user_id: str) -> UserContext:
    mapping = {
        ADMIN_CTX.user_id: ADMIN_CTX,
        AM_DELHI_CTX.user_id: AM_DELHI_CTX,
        FIELD_OFFICER_CTX.user_id: FIELD_OFFICER_CTX,
    }
    if user_id in mapping:
        return mapping[user_id]
    from fastapi import HTTPException, status
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")


class DeploymentReadinessSecurityTests(unittest.TestCase):
    def setUp(self):
        self.mock_db = MagicMock()
        app.dependency_overrides[get_db] = lambda: self.mock_db
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()

    # 1. Settings & Database URL Encoding
    def test_database_url_encodes_special_characters(self):
        s = Settings(
            _env_file=None,
            ENVIRONMENT="test",
            DB_HOST="127.0.0.1",
            DB_USER="u@1",
            DB_PASSWORD="p@ss#word:123/?",
            DB_NAME="test_db",
            JWT_SECRET_KEY="x" * 32,
        )
        self.assertIn("u%401:p%40ss%23word%3A123%2F%3F@127.0.0.1", s.database_url)

    def test_production_requires_jwt_secret(self):
        with self.assertRaises(RuntimeError):
            Settings(
                _env_file=None,
                ENVIRONMENT="production",
                DB_HOST="127.0.0.1",
                DB_USER="prod",
                DB_PASSWORD="pw",
                DB_NAME="qr_digital_attendance",
                JWT_SECRET_KEY="",
            )

    # 2. JWT Authentication & Forgery Rejection
    def test_signed_jwt_roundtrip_and_reject_forged_tokens(self):
        token = create_access_token(AM_DELHI_CTX)
        payload = decode_access_token(token)
        self.assertEqual(payload["sub"], "ED-001")

        with patch("app.dependencies.auth.UserService.get_user_context_by_user_id", side_effect=_mock_user_lookup):
            # Valid signed JWT succeeds
            res_ok = self.client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
            self.assertEqual(res_ok.status_code, 200)
            self.assertEqual(res_ok.json()["user_id"], "ED-001")

            # Legacy unsigned token_<user_id> rejected
            res_legacy = self.client.get("/api/v1/auth/me", headers={"Authorization": "Bearer token_D001"})
            self.assertEqual(res_legacy.status_code, 401)

            # Raw user_id rejected
            res_raw = self.client.get("/api/v1/auth/me", headers={"Authorization": "Bearer D001"})
            self.assertEqual(res_raw.status_code, 401)

            # X-User-ID without Bearer rejected
            res_xuid = self.client.get("/api/v1/auth/me", headers={"X-User-ID": "D001"})
            self.assertEqual(res_xuid.status_code, 401)

            # Forged JWT signed with wrong secret rejected
            forged = jwt.encode(
                {"sub": "D001", "exp": int((datetime.now(timezone.utc) + timedelta(hours=1)).timestamp())},
                "wrong-secret-key-00000000000000000",
                algorithm="HS256",
            )
            res_forged = self.client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {forged}"})
            self.assertEqual(res_forged.status_code, 401)

            # Expired JWT rejected
            expired = jwt.encode(
                {"sub": "D001", "exp": int((datetime.now(timezone.utc) - timedelta(minutes=5)).timestamp())},
                settings.JWT_SECRET_KEY,
                algorithm="HS256",
            )
            res_exp = self.client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"})
            self.assertEqual(res_exp.status_code, 401)

    # 3. Password Verification (bcrypt + legacy upgrade)
    def test_bcrypt_password_and_plaintext_upgrade_detection(self):
        hashed = hash_password("Secret@2026")
        ok, needs_rehash = verify_password("Secret@2026", hashed)
        self.assertTrue(ok)
        self.assertFalse(needs_rehash)

        bad, _ = verify_password("WrongPass", hashed)
        self.assertFalse(bad)

        ok_legacy, needs_rehash_legacy = verify_password("Legacy@123", "Legacy@123")
        self.assertTrue(ok_legacy)
        self.assertTrue(needs_rehash_legacy)

    # 4. Patrol Reports Auth & Branch Isolation (No Admin Fallback)
    def test_patrol_reports_require_auth_and_enforce_branch(self):
        # Unauthenticated blocked
        for path in ["/patrol/tours", "/api/v1/patrol/tours", "/assessments/sites", "/api/v1/assessments/sites", "/patrol/tours/99"]:
            r = self.client.get(path)
            self.assertEqual(r.status_code, 401, f"Expected 401 for unauthenticated {path}")

        r_bulk = self.client.post("/api/v1/patrol/bulk-pdf", json={"tourIds": [1]})
        self.assertEqual(r_bulk.status_code, 401)

        # Cross-branch visit blocked with 403 (never retried as ADMIN)
        am_token = create_access_token(AM_DELHI_CTX)
        other_branch_visit = SimpleNamespace(oid=99, branch_oid=3)  # Pune branch, Delhi AM has [8]
        with patch("app.dependencies.auth.UserService.get_user_context_by_user_id", side_effect=_mock_user_lookup), \
             patch("app.repositories.field_officer_tour_repository.FieldOfficerTourRepository.get_visit_by_oid", return_value=other_branch_visit):
            res = self.client.get("/api/v1/patrol/tours/99", headers={"Authorization": f"Bearer {am_token}"})
            self.assertEqual(res.status_code, 403)

    # 5. Notification Outbox Protection
    def test_outbox_endpoints_require_worker_key_or_admin(self):
        claim_body = {"worker_id": "w1", "limit": 5, "lease_seconds": 60}
        ack_body = {"claim_token": "tok", "status": "SENT"}

        self.assertEqual(self.client.post("/api/v1/tours/outbox/claim", json=claim_body).status_code, 401)
        self.assertEqual(self.client.post("/api/v1/tours/outbox/1/ack", json=ack_body).status_code, 401)

        # Wrong worker key rejected with 403
        self.assertEqual(
            self.client.post("/api/v1/tours/outbox/claim", json=claim_body, headers={"X-Outbox-Worker-Key": "bad"}).status_code,
            403,
        )

        # Non-admin JWT rejected with 403
        am_token = create_access_token(AM_DELHI_CTX)
        with patch("app.dependencies.auth.UserService.get_user_context_by_user_id", side_effect=_mock_user_lookup):
            self.assertEqual(
                self.client.post("/api/v1/tours/outbox/claim", json=claim_body, headers={"Authorization": f"Bearer {am_token}"}).status_code,
                403,
            )

        # Valid worker key allowed
        with patch("app.services.field_officer_tour_service.FieldOfficerTourService.claim_outbox_notifications", return_value=[]):
            res_ok = self.client.post(
                "/api/v1/tours/outbox/claim",
                json=claim_body,
                headers={"X-Outbox-Worker-Key": "offline-test-outbox-worker-key"},
            )
            self.assertEqual(res_ok.status_code, 200)

    # 6. Role Restrictions (FIELD_OFFICER blocked from management operations)
    def test_field_officer_blocked_from_manager_mutations(self):
        fo_token = create_access_token(FIELD_OFFICER_CTX)
        headers = {"Authorization": f"Bearer {fo_token}"}

        with patch("app.dependencies.auth.UserService.get_user_context_by_user_id", side_effect=_mock_user_lookup):
            # Admin track history control blocked
            self.assertEqual(self.client.get("/api/v1/admin/employees/track-history", headers=headers).status_code, 403)
            self.assertEqual(
                self.client.patch("/api/v1/admin/employees/200/track-history", json={"track_history_enabled": 0}, headers=headers).status_code,
                403,
            )

            # Site allocation blocked
            self.assertEqual(
                self.client.post("/api/v1/site-allocations/allocate", json={"employee_oid": 200, "site_oids": [1]}, headers=headers).status_code,
                403,
            )

            # Visit plan mutation blocked
            self.assertEqual(
                self.client.post(
                    "/api/v1/visits/plans",
                    json={"planning_type": "SINGLE", "employee_oid": 200, "visit_date": "2026-12-02"},
                    headers=headers,
                ).status_code,
                403,
            )

            # Tour authoring & question bank mutations blocked
            self.assertEqual(
                self.client.post("/api/v1/tours", json={"branch_oid": 8, "tour_name": "Unauthorized"}, headers=headers).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    "/api/v1/tours/question-bank",
                    json={"text": "Q?", "response_type": "YES_NO"},
                    headers=headers,
                ).status_code,
                403,
            )

            # Permitted: Field officer can read own inbox
            with patch("app.services.field_officer_tour_service.FieldOfficerTourService.get_user_inbox", return_value=[]):
                self.assertEqual(self.client.get("/api/v1/tours/inbox", headers=headers).status_code, 200)

    # 7. Evidence Upload Persistence, Magic Bytes, Serving & Traversal Protection
    def test_evidence_upload_persists_valid_image_and_rejects_spoof(self):
        fo_token = create_access_token(FIELD_OFFICER_CTX)
        headers = {"Authorization": f"Bearer {fo_token}"}

        fake_visit = SimpleNamespace(
            oid=77,
            branch_oid=8,
            officer_oid=200,
            tour_snapshot_json={"checkpoints": [{"oid": 5, "questions": [{"oid": 11}]}]},
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            orig_upload_dir = settings.UPLOAD_DIR
            settings.UPLOAD_DIR = tmpdir
            try:
                with patch("app.dependencies.auth.UserService.get_user_context_by_user_id", side_effect=_mock_user_lookup), \
                     patch("app.repositories.field_officer_tour_repository.FieldOfficerTourRepository.get_visit_by_oid", return_value=fake_visit), \
                     patch("app.services.field_officer_tour_service.FieldOfficerTourService.resolve_authenticated_officer_oid", return_value=200), \
                     patch("app.services.field_officer_tour_service.FieldOfficerTourService.validate_question_against_snapshot"):

                    # Spoofed MIME: plain text claiming image/jpeg -> rejected 422
                    res_spoof = self.client.post(
                        "/api/v1/tours/evidence/upload",
                        headers=headers,
                        data={"tour_visit_oid": "77", "checkpoint_oid": "5", "question_oid": "11"},
                        files={"file": ("evil.jpg", io.BytesIO(b"not-an-image"), "image/jpeg")},
                    )
                    self.assertEqual(res_spoof.status_code, 422)

                    # Valid PNG magic header -> persisted to disk
                    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
                    res_ok = self.client.post(
                        "/api/v1/tours/evidence/upload",
                        headers=headers,
                        data={"tour_visit_oid": "77", "checkpoint_oid": "5", "question_oid": "11"},
                        files={"file": ("../../photo.png", io.BytesIO(png_bytes), "image/png")},
                    )
                    self.assertEqual(res_ok.status_code, 201)
                    body = res_ok.json()
                    self.assertTrue(body["file_path"].startswith("/uploads/tours/77/"))
                    self.assertEqual(body["file_name"], "photo.png")

                    # Unauthenticated direct /uploads/ access blocked (401)
                    unauth_served = self.client.get(body["file_path"])
                    self.assertEqual(unauth_served.status_code, 401)

                    # Authenticated owner can retrieve uploaded evidence
                    served = self.client.get(body["file_path"], headers=headers)
                    self.assertEqual(served.status_code, 200)
                    self.assertEqual(served.content, png_bytes)

                    # Missing file returns 404 (not fake SVG) for authenticated owner
                    missing = self.client.get("/uploads/tours/77/does-not-exist.jpg", headers=headers)
                    self.assertEqual(missing.status_code, 404)

                    # Path traversal blocked
                    trav = self.client.get("/uploads/tours/../../am_backend/.env", headers=headers)
                    self.assertIn(trav.status_code, (403, 404))
            finally:
                settings.UPLOAD_DIR = orig_upload_dir

    # 8. Router Deduplication & Health & CORS Policy
    def test_no_double_api_v1_patrol_routes(self):
        paths = [getattr(r, "path", "") for r in app.routes]
        self.assertIn("/api/v1/patrol/tours", paths)
        self.assertIn("/patrol/tours", paths)
        self.assertIn("/api/v1/auth/login", paths)
        self.assertIn("/v1/auth/login", paths)
        self.assertNotIn("/api/v1/api/v1/patrol/tours", paths)
        self.assertNotIn("/v1/api/v1/patrol/tours", paths)

    # 9. Login Flows Across Roles, Mobile /v1 Prefix, Invalid Creds & Legacy Hash Upgrade
    def test_login_endpoints_and_legacy_password_upgrade(self):
        bcrypt_admin_pw = hash_password("AdminPass@2026")
        bcrypt_am_pw = hash_password("ManagerPass@2026")

        creds_map = {
            "D001": {"oid": 1, "user_account_oid": 1, "user_id": "D001", "password": bcrypt_admin_pw, "is_active": 1},
            "ED-001": {"oid": 2, "user_account_oid": 10, "user_id": "ED-001", "password": bcrypt_am_pw, "is_active": 1},
            "EMP009": {"oid": 3, "user_account_oid": 20, "user_id": "EMP009", "password": "LegacyOfficerPassword", "is_active": 1},
            "DISABLED": {"oid": 4, "user_account_oid": 30, "user_id": "DISABLED", "password": bcrypt_admin_pw, "is_active": 0},
        }
        ctx_by_oid = {
            1: ADMIN_CTX,
            10: AM_DELHI_CTX,
            20: FIELD_OFFICER_CTX,
        }

        with patch("app.repositories.user_repository.UserRepository.get_credentials_by_user_id", side_effect=lambda _db, u: creds_map.get(u)), \
             patch("app.services.user_service.UserService.get_user_context", side_effect=lambda _db, oid: ctx_by_oid[oid]), \
             patch("app.repositories.user_repository.UserRepository.update_credential_password_hash") as mock_upgrade:
            # Admin & AM login on Web endpoint (/api/v1/auth/login)
            r_admin = self.client.post("/api/v1/auth/login", json={"username": "D001", "password": "AdminPass@2026"})
            self.assertEqual(r_admin.status_code, 200)
            self.assertEqual(r_admin.json()["token_type"], "bearer")
            self.assertEqual(r_admin.json()["user"]["app_role"], RoleType.ADMIN.value)
            self.assertEqual(decode_access_token(r_admin.json()["access_token"])["sub"], "D001")
            mock_upgrade.assert_not_called()

            r_am = self.client.post("/api/v1/auth/login", json={"username": "ED-001", "password": "ManagerPass@2026"})
            self.assertEqual(r_am.status_code, 200)
            self.assertEqual(r_am.json()["user"]["branch_oid"], 8)

            # Wrong password -> 401 and MUST NOT upgrade password hash
            r_wrong = self.client.post("/api/v1/auth/login", json={"username": "EMP009", "password": "WrongPassword"})
            self.assertEqual(r_wrong.status_code, 401)
            mock_upgrade.assert_not_called()

            # Missing/blank credentials -> 401
            r_blank = self.client.post("/api/v1/auth/login", json={"username": "  ", "password": ""})
            self.assertEqual(r_blank.status_code, 401)

            # Deactivated user -> 403
            r_disabled = self.client.post("/api/v1/auth/login", json={"username": "DISABLED", "password": "AdminPass@2026"})
            self.assertEqual(r_disabled.status_code, 403)

            # Field Officer login via Mobile prefix (/v1/auth/login) with legacy plaintext password -> triggers bcrypt upgrade
            r_fo_mobile = self.client.post("/v1/auth/login", json={"username": "EMP009", "password": "LegacyOfficerPassword"})
            self.assertEqual(r_fo_mobile.status_code, 200)
            fo_body = r_fo_mobile.json()
            self.assertEqual(fo_body["user"]["app_role"], RoleType.FIELD_OFFICER.value)
            self.assertEqual(decode_access_token(fo_body["access_token"])["sub"], "EMP009")
            mock_upgrade.assert_called_once()
            upgraded_hash = mock_upgrade.call_args.args[2]
            self.assertTrue(upgraded_hash.startswith("$2"))

    # 10. Evidence Upload Format Coverage (JPEG, WebP, Empty, Oversized, Ownership)
    def test_evidence_upload_jpeg_webp_empty_oversized_and_ownership(self):
        fo_token = create_access_token(FIELD_OFFICER_CTX)
        headers = {"Authorization": f"Bearer {fo_token}"}

        own_visit = SimpleNamespace(
            oid=88,
            branch_oid=8,
            officer_oid=200,
            tour_snapshot_json={"checkpoints": [{"oid": 5, "questions": [{"oid": 11}]}]},
        )
        other_officer_visit = SimpleNamespace(
            oid=89,
            branch_oid=8,
            officer_oid=999,
            tour_snapshot_json={"checkpoints": [{"oid": 5, "questions": [{"oid": 11}]}]},
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            orig_upload_dir = settings.UPLOAD_DIR
            settings.UPLOAD_DIR = tmpdir
            try:
                with patch("app.dependencies.auth.UserService.get_user_context_by_user_id", side_effect=_mock_user_lookup), \
                     patch("app.repositories.field_officer_tour_repository.FieldOfficerTourRepository.get_visit_by_oid", return_value=own_visit), \
                     patch("app.services.field_officer_tour_service.FieldOfficerTourService.resolve_authenticated_officer_oid", return_value=200), \
                     patch("app.services.field_officer_tour_service.FieldOfficerTourService.validate_question_against_snapshot"):

                    # Valid JPEG (unauthenticated blocked; authenticated allowed)
                    jpeg_bytes = b"\xff\xd8\xff\xe0" + b"\x00" * 32
                    r_jpg = self.client.post(
                        "/api/v1/tours/evidence/upload",
                        headers=headers,
                        data={"tour_visit_oid": "88", "checkpoint_oid": "5", "question_oid": "11"},
                        files={"file": ("evidence.jpg", io.BytesIO(jpeg_bytes), "image/jpeg")},
                    )
                    self.assertEqual(r_jpg.status_code, 201)
                    self.assertEqual(self.client.get(r_jpg.json()["file_path"]).status_code, 401)
                    self.assertEqual(self.client.get(r_jpg.json()["file_path"], headers=headers).content, jpeg_bytes)

                    # Valid WebP (authenticated allowed)
                    webp_bytes = b"RIFF\x24\x00\x00\x00WEBP" + b"\x00" * 24
                    r_webp = self.client.post(
                        "/api/v1/tours/evidence/upload",
                        headers=headers,
                        data={"tour_visit_oid": "88", "checkpoint_oid": "5", "question_oid": "11"},
                        files={"file": ("evidence.webp", io.BytesIO(webp_bytes), "image/webp")},
                    )
                    self.assertEqual(r_webp.status_code, 201)
                    self.assertEqual(self.client.get(r_webp.json()["file_path"], headers=headers).content, webp_bytes)

                    # Empty file rejected with 422
                    r_empty = self.client.post(
                        "/api/v1/tours/evidence/upload",
                        headers=headers,
                        data={"tour_visit_oid": "88", "checkpoint_oid": "5", "question_oid": "11"},
                        files={"file": ("empty.png", io.BytesIO(b""), "image/png")},
                    )
                    self.assertEqual(r_empty.status_code, 422)

                    # Oversized (>10MB) rejected with 413
                    too_big = b"\x89PNG\r\n\x1a\n" + b"A" * (10 * 1024 * 1024 + 1)
                    r_big = self.client.post(
                        "/api/v1/tours/evidence/upload",
                        headers=headers,
                        data={"tour_visit_oid": "88", "checkpoint_oid": "5", "question_oid": "11"},
                        files={"file": ("huge.png", io.BytesIO(too_big), "image/png")},
                    )
                    self.assertEqual(r_big.status_code, 413)

                # Another officer's visit blocked with 403
                with patch("app.dependencies.auth.UserService.get_user_context_by_user_id", side_effect=_mock_user_lookup), \
                     patch("app.repositories.field_officer_tour_repository.FieldOfficerTourRepository.get_visit_by_oid", return_value=other_officer_visit), \
                     patch("app.services.field_officer_tour_service.FieldOfficerTourService.resolve_authenticated_officer_oid", return_value=200):
                    r_other = self.client.post(
                        "/api/v1/tours/evidence/upload",
                        headers=headers,
                        data={"tour_visit_oid": "89", "checkpoint_oid": "5", "question_oid": "11"},
                        files={"file": ("photo.png", io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"\x00" * 16), "image/png")},
                    )
                    self.assertEqual(r_other.status_code, 403)
            finally:
                settings.UPLOAD_DIR = orig_upload_dir

    # 11. Health Endpoints & CORS Regex Restriction
    def test_health_endpoints_and_cors_configuration(self):
        # Healthy DB
        self.mock_db.execute.return_value = 1
        for ep in ["/api/v1/health", "/v1/health"]:
            res = self.client.get(ep)
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.json(), {"status": "healthy"})

        # Failing DB -> 503 without leaking connection string
        self.mock_db.execute.side_effect = RuntimeError("db unavailable")
        res_fail = self.client.get("/api/v1/health")
        self.assertEqual(res_fail.status_code, 503)
        self.assertEqual(res_fail.json(), {"status": "unhealthy"})

        # Non-dev/staging CORS middleware restricts wildcard local regex
        cors_mw = [m for m in app.user_middleware if m.cls.__name__ == "CORSMiddleware"]
        self.assertTrue(cors_mw)
        self.assertIsNone(cors_mw[0].kwargs.get("allow_origin_regex"))

    # 12. Module Regression: Dashboard, Visits, Planning, Tracking, Reports, Analytics, Attendance, Tours, Admin
    def test_module_routes_branch_scoping_and_admin_access(self):
        am_token = create_access_token(AM_DELHI_CTX)
        admin_token = create_access_token(ADMIN_CTX)
        am_headers = {"Authorization": f"Bearer {am_token}"}
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        with patch("app.dependencies.auth.UserService.get_user_context_by_user_id", side_effect=_mock_user_lookup):
            # Dashboard loading (AM authorized scope passes; unauthorized branch_oid=3 rejected 403)
            with patch("app.services.dashboard_service.DashboardService.get_dashboard_summary", return_value={
                "summary": {"present": 1, "absent": 0, "plannedVisits": 2, "completedVisitsToday": 1},
                "officers": [],
                "target_date": "2026-12-02",
            }):
                self.assertEqual(self.client.get("/api/v1/dashboard", headers=am_headers).status_code, 200)
                self.assertEqual(self.client.get("/api/v1/dashboard?branch_oid=3", headers=am_headers).status_code, 403)

            # Site & Visit Access + Weekly/Monthly Planning
            with patch("app.services.visit_service.VisitService.get_sites", return_value={"data": []}):
                self.assertEqual(self.client.get("/api/v1/visits/sites", headers=am_headers).status_code, 200)
                self.assertEqual(self.client.get("/api/v1/visits/sites?branch_oid=3", headers=am_headers).status_code, 403)

            with patch("app.services.visit_service.VisitService.list_plans", return_value={"data": []}):
                self.assertEqual(self.client.get("/api/v1/visits/plans?planning_type=WEEKLY", headers=am_headers).status_code, 200)
                self.assertEqual(self.client.get("/api/v1/visits/plans?planning_type=MONTHLY&branch_oid=3", headers=am_headers).status_code, 403)

            with patch("app.services.visit_service.VisitService.create_plan", return_value={
                "data": {
                    "oid": 501,
                    "plan_code": "WK-001",
                    "planning_type": "WEEKLY",
                    "employee_oid": 200,
                    "planning_method": "MANUAL",
                    "status": "DRAFT",
                    "total_sites": 0,
                    "total_visits": 0,
                    "visits_done": 0,
                    "plan_creator_type": "MANAGER",
                    "sites": [],
                    "custom_visits": [],
                }
            }):
                r_plan = self.client.post(
                    "/api/v1/visits/plans",
                    headers=am_headers,
                    json={"planning_type": "WEEKLY", "employee_oid": 200, "week_start_date": "2026-12-01", "week_end_date": "2026-12-07"},
                )
                self.assertEqual(r_plan.status_code, 201)

            # Tracking (/live + /history cross-branch isolation)
            with patch("app.services.tracking_service.TrackingService.get_live_tracking_data", return_value={"officers": []}):
                self.assertEqual(self.client.get("/api/v1/tracking/live", headers=am_headers).status_code, 200)
                self.assertEqual(self.client.get("/api/v1/tracking/live?branch_oid=3", headers=am_headers).status_code, 403)

            other_branch_emp = SimpleNamespace(oid=999, BRANCH=3, AREA_MANAGER_OID=None)
            self.mock_db.query.return_value.filter.return_value.first.return_value = other_branch_emp
            r_hist_403 = self.client.get("/api/v1/tracking/history?employee_oid=999&date=2026-12-02", headers=am_headers)
            self.assertEqual(r_hist_403.status_code, 403)

            # Reports & Analytics & Attendance cross-branch 403
            with patch("app.services.report_service.ReportService.get_officers", return_value=[]):
                self.assertEqual(self.client.get("/api/v1/reports/officers", headers=am_headers).status_code, 200)
                self.assertEqual(self.client.get("/api/v1/reports/officers?branch_oid=3", headers=am_headers).status_code, 403)

            self.mock_db.execute.return_value.mappings.return_value.first.return_value = {
                "employee_oid": 999, "officer": "Other Officer", "emp_code": "EMP999", "branch": 3, "company_id": 1, "area_manager_oid": None
            }
            self.assertEqual(self.client.get("/api/v1/reports/combined/999", headers=am_headers).status_code, 403)
            self.assertEqual(self.client.get("/api/v1/analytics/summary?branch_oid=3", headers=am_headers).status_code, 403)
            self.assertEqual(self.client.get("/api/v1/attendance?branch_oid=3", headers=am_headers).status_code, 403)

            # Tours & Checklists: AM permitted for branch 8, denied for branch 3; Admin track-history query allowed
            with patch("app.services.field_officer_tour_service.FieldOfficerTourService.get_tours", return_value=[]):
                self.assertEqual(self.client.get("/api/v1/tours", headers=am_headers).status_code, 200)

            self.assertEqual(
                self.client.post("/api/v1/tours", headers=am_headers, json={"branch_oid": 3, "tour_name": "Other Branch Tour"}).status_code,
                403,
            )

            self.mock_db.query.return_value.outerjoin.return_value.filter.return_value.all.return_value = []
            self.assertEqual(self.client.get("/api/v1/admin/employees/track-history", headers=admin_headers).status_code, 200)

    # 13. Attachment & ZIP Download Security + Signed Media Previews
    def test_media_zip_and_signed_media_delivery_security(self):
        am_token = create_access_token(AM_DELHI_CTX)
        fo_token = create_access_token(FIELD_OFFICER_CTX)
        am_headers = {"Authorization": f"Bearer {am_token}"}
        fo_headers = {"Authorization": f"Bearer {fo_token}"}

        delhi_visit = SimpleNamespace(oid=77, branch_oid=8, officer_oid=200)
        pune_visit = SimpleNamespace(oid=99, branch_oid=3, officer_oid=999)
        other_delhi_visit = SimpleNamespace(oid=78, branch_oid=8, officer_oid=999)

        with tempfile.TemporaryDirectory() as tmpdir:
            orig_upload_dir = settings.UPLOAD_DIR
            settings.UPLOAD_DIR = tmpdir
            try:
                tour_dir = Path(tmpdir) / "tours" / "77"
                tour_dir.mkdir(parents=True, exist_ok=True)
                img_path = tour_dir / "evidence_77_5_11_abcd.png"
                png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
                img_path.write_bytes(png_bytes)

                other_dir = Path(tmpdir) / "tours" / "99"
                other_dir.mkdir(parents=True, exist_ok=True)
                pune_img = other_dir / "secret.png"
                pune_img.write_bytes(b"\x89PNG\r\n\x1a\nSECRET")

                # Genuine public logo remains accessible without auth
                logo_file = Path(tmpdir) / "eagle_logo.png"
                logo_file.write_bytes(b"\x89PNG\r\n\x1a\nLOGO")
                self.assertEqual(self.client.get("/uploads/eagle_logo.png").content, b"\x89PNG\r\n\x1a\nLOGO")

                # 1. Unauthenticated ZIP & direct protected media blocked (401)
                self.assertEqual(self.client.post("/api/v1/patrol/media-zip", json={"shift_ids": [77]}).status_code, 401)
                self.assertEqual(self.client.get("/uploads/tours/77/evidence_77_5_11_abcd.png").status_code, 401)

                visit_map = {77: delhi_visit, 78: other_delhi_visit, 99: pune_visit}
                delhi_report = {
                    "visit": {
                        "oid": 77,
                        "site_name": "Delhi Tower",
                        "officer_name": "Field Officer Nine",
                        "branch_oid": 8,
                        "officer_oid": 200,
                    },
                    "blueprint_snapshot": {"checkpoints": [{"oid": 5, "checkpoint_name": "Main Gate"}]},
                    "responses": [
                        {
                            "checkpoint_oid": 5,
                            "photos": ["/uploads/tours/77/evidence_77_5_11_abcd.png", "/uploads/tours/77/../../etc/passwd"],
                        }
                    ],
                }

                def _mock_exec_details(_db, user, sid):
                    from app.services.field_officer_tour_service import FieldOfficerTourService
                    v = visit_map[sid]
                    FieldOfficerTourService.validate_user_branch_access(user, v.branch_oid)
                    return delhi_report

                with patch("app.dependencies.auth.UserService.get_user_context_by_user_id", side_effect=_mock_user_lookup), \
                     patch("app.repositories.field_officer_tour_repository.FieldOfficerTourRepository.get_visit_by_oid", side_effect=lambda _db, sid: visit_map.get(sid)), \
                     patch("app.services.field_officer_tour_service.FieldOfficerTourService.resolve_authenticated_officer_oid", return_value=200), \
                     patch("app.services.field_officer_tour_service.FieldOfficerTourService.get_execution_report_details", side_effect=_mock_exec_details):

                    # 2. Cross-branch AM blocked from Pune ZIP & Pune direct upload (403)
                    self.assertEqual(
                        self.client.post("/api/v1/patrol/media-zip", headers=am_headers, json={"shift_ids": [99]}).status_code,
                        403,
                    )
                    self.assertEqual(
                        self.client.get("/uploads/tours/99/secret.png", headers=am_headers).status_code,
                        403,
                    )

                    # 3. Cross-officer Field Officer blocked from other officer's ZIP & direct upload (403)
                    self.assertEqual(
                        self.client.post("/api/v1/patrol/media-zip", headers=fo_headers, json={"shift_ids": [78]}).status_code,
                        403,
                    )
                    self.assertEqual(
                        self.client.get("/uploads/tours/78/secret.png", headers=fo_headers).status_code,
                        403,
                    )

                    # 4. Authorized AM downloads valid unencrypted, shareable ZIP (200) skipping traversal entries
                    r_zip = self.client.post("/api/v1/patrol/media-zip", headers=am_headers, json={"shift_ids": [77]})
                    self.assertEqual(r_zip.status_code, 200)
                    self.assertEqual(r_zip.headers["content-type"], "application/zip")
                    with zipfile.ZipFile(io.BytesIO(r_zip.content)) as zf:
                        names = zf.namelist()
                        self.assertEqual(len(names), 1)
                        self.assertNotIn("..", names[0])
                        self.assertEqual(zf.read(names[0]), png_bytes)

                    # 5. Path-scoped signed URL allows image/PDF preview & blocks swaps/replay
                    signed_url = sign_upload_url("/uploads/tours/77/evidence_77_5_11_abcd.png", AM_DELHI_CTX)
                    self.assertIn("?token=", signed_url)
                    self.assertEqual(self.client.get(signed_url).content, png_bytes)

                    # Media token cannot be swapped onto another file (403)
                    media_tok = create_media_token(AM_DELHI_CTX, "/uploads/tours/77/evidence_77_5_11_abcd.png")
                    self.assertEqual(
                        self.client.get(f"/uploads/tours/99/secret.png?token={media_tok}").status_code,
                        403,
                    )

                    # Media token cannot be replayed as Bearer API token (401)
                    self.assertEqual(
                        self.client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {media_tok}"}).status_code,
                        401,
                    )

                    # Expired media token rejected (401)
                    expired_media = jwt.encode(
                        {
                            "typ": "media",
                            "sub": "ED-001",
                            "path": "tours/77/evidence_77_5_11_abcd.png",
                            "exp": int((datetime.now(timezone.utc) - timedelta(minutes=5)).timestamp()),
                        },
                        settings.JWT_SECRET_KEY,
                        algorithm="HS256",
                    )
                    self.assertEqual(
                        self.client.get(f"/uploads/tours/77/evidence_77_5_11_abcd.png?token={expired_media}").status_code,
                        401,
                    )
            finally:
                settings.UPLOAD_DIR = orig_upload_dir


if __name__ == "__main__":
    unittest.main()
