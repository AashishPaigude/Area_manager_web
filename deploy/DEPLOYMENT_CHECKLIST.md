# Vigilo Area Manager — Production Deployment & Operations Checklist

This checklist separates **local verification commands** (already executed safely without touching AWS RDS) from **AWS production commands** (to be executed only during an approved deployment window).

---

## 1. Local Prerequisites

- **OS:** Linux (Ubuntu 22.04+ on AWS EC2) or Windows (local verification)
- **Node.js / npm:** Node.js `>= 20.x` and `npm >= 10.x`
- **Python:** Python `>= 3.12` with `venv` support
- **Web / Process Stack (AWS Production):** PM2, Nginx, TLS certificates (e.g., Certbot / Let's Encrypt), network access to the MySQL `8.0+` database

---

## 2. Frontend Installation

- **Local Verification:** `npm ci` inside `am_frontend/` (uses locked versions from `am_frontend/package-lock.json`).
- **AWS Production (Later):**
  ```bash
  cd /home/ubuntu/Vigilo_Area_Manager/am_frontend
  npm ci
  ```

---

## 3. Backend Installation

- **Local Verification:** Verified imports against `am_backend/requirements.txt` (including `httpx`, `bcrypt`, `PyJWT`).
- **AWS Production (Later):**
  ```bash
  cd /home/ubuntu/Vigilo_Area_Manager/am_backend
  python3 -m venv venv
  source venv/bin/activate
  pip install --upgrade pip
  pip install -r requirements.txt
  ```

---

## 4. Required Environment Variable Names

### Backend (`am_backend/.env` — never commit real files)

See [`am_backend/.env.example`](../am_backend/.env.example):

- `APP_NAME`
- `ENVIRONMENT` (`production`)
- `LOG_LEVEL` (`INFO`)
- `DB_HOST`
- `DB_PORT` (`3306`)
- `DB_USER`
- `DB_PASSWORD`
- `DB_NAME` (`qr_digital_attendance`)
- `ALLOWED_ORIGINS` (comma-separated exact HTTPS origins)
- `JWT_SECRET_KEY` (required in production; minimum 32 characters — recommend 64+ cryptographically random hex/base64 chars)
- `JWT_ALGORITHM` (`HS256`)
- `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` (`480`)
- `OUTBOX_WORKER_KEY` (random secret for headless notification outbox workers)
- `UPLOAD_DIR` (`/home/ubuntu/Vigilo_Area_Manager/am_backend/uploads`)

### Frontend (`am_frontend/.env.production` or build shell environment)

See [`am_frontend/.env.example`](../am_frontend/.env.example):

- `VITE_API_BASE_URL` (leave empty for same-origin HTTPS Nginx reverse proxy `/api/v1` -> `127.0.0.1:8005`, or set explicit `https://<api-origin>`)
- `VITE_MEDIA_BASE_URL` (leave empty when sharing origin with the API/Nginx `/uploads/` route)

---

## 5. Safe Production Configuration Requirements

- `ENVIRONMENT=production` sets `FastAPI(debug=False)`, disables reload, restricts CORS to explicit `ALLOWED_ORIGINS` (`allow_origin_regex=None`), and enforces `JWT_SECRET_KEY` length >= 32 chars at startup.
- `run.py` binds to `127.0.0.1:8005` and forces `reload=False` when `ENVIRONMENT != "development"` or under `PM2_HOME`.
- Database credentials in `DB_USER` / `DB_PASSWORD` are safely URL-encoded via `urllib.parse.quote_plus`.
- Legacy plaintext credentials in `USER_CREDENTIALS` are verified constant-time and automatically upgraded per-user to bcrypt hashes upon valid login only.

---

## 6. Frontend Production Build

- **Executed Locally:**
  ```bash
  cd am_frontend
  npx tsc -p tsconfig.app.json --noEmit
  npx tsc -p tsconfig.node.json --noEmit
  npm run lint
  npm run build
  ```
- **AWS Production (Later):** Run `npm run build` in `/home/ubuntu/Vigilo_Area_Manager/am_frontend` to populate `am_frontend/dist/`.

---

## 7. Backend Startup Command

- Direct non-reload startup command bound behind Nginx:
  ```bash
  uvicorn main:app --host 127.0.0.1 --port 8005 --workers 2 --proxy-headers
  ```
  (Alternatively `python run.py`, which binds `127.0.0.1:8005` with `reload=False` in production.)

---

## 8. PM2 Startup & Restart Commands (AWS Production Only — Do Not Run Locally)

Matches [`deploy/ecosystem.config.cjs`](ecosystem.config.cjs) (`name: "vigilo-am-backend"`, `fork` mode, `watch: false`, no `--reload`, `ENVIRONMENT: "production"`):

```bash
pm2 start /home/ubuntu/Vigilo_Area_Manager/deploy/ecosystem.config.cjs
pm2 save
# On subsequent deployments:
pm2 restart vigilo-am-backend --update-env
pm2 logs vigilo-am-backend --lines 100
```

---

## 9. Nginx Configuration Requirements

Matches [`deploy/nginx.vigilo-am.conf.example`](nginx.vigilo-am.conf.example):

- Serve `am_frontend/dist` with SPA fallback: `try_files $uri $uri/ /index.html;`
- Reverse-proxy backend prefixes to `http://127.0.0.1:8005`:
  - `location /api/`
  - `location /v1/`
  - `location /uploads/`
  - `location = /health`
- Forward standard headers: `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`.
- Set `client_max_body_size 15M;` so `10MB` evidence image uploads are not rejected at the proxy layer.
- **AWS Production Validation (Later):** `sudo nginx -t && sudo systemctl reload nginx`

---

## 10. HTTPS & Domain Requirements

- Terminate TLS on Nginx (port `443 ssl http2`) and redirect HTTP port `80` to HTTPS (`301 https://$host$request_uri`).
- Set `ALLOWED_ORIGINS` in `am_backend/.env` to match the exact production `https://<your-domain>` origin(s) with no trailing slash and no wildcard `*`.
- Set security headers (`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`).

---

## 11. Upload Directory & Permissions (AWS Production Only)

- Ensure persistent upload and log directories exist and are owned by the PM2 runtime user before starting Uvicorn:
  ```bash
  mkdir -p /home/ubuntu/Vigilo_Area_Manager/am_backend/uploads /home/ubuntu/Vigilo_Area_Manager/am_backend/logs
  chown -R ubuntu:ubuntu /home/ubuntu/Vigilo_Area_Manager/am_backend/uploads /home/ubuntu/Vigilo_Area_Manager/am_backend/logs
  chmod 750 /home/ubuntu/Vigilo_Area_Manager/am_backend/uploads
  ```
- Evidence uploads currently validate MIME + JPEG/PNG/WebP magic bytes, sanitize filenames, enforce a `10MB` limit, and serve via `/uploads/{file_path:path}` with `Path.resolve()` traversal protection and `404` on missing files.

---

## 12. Health Checks

- **Backend / Database Health:**
  - `GET http://127.0.0.1:8005/health` (and `/api/v1/health`, `/v1/health`)
  - Expected healthy response: HTTP `200`, body `{"status":"healthy"}`
  - Unhealthy database response: HTTP `503`, body `{"status":"unhealthy"}` (does not leak credentials or SQL strings)

---

## 13. Post-Deployment Smoke Tests (AWS Production Only)

1. Verify `curl -f http://127.0.0.1:8005/health` returns `{"status":"healthy"}`.
2. Verify unauthenticated protection: `curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8005/api/v1/patrol/tours` returns `401`.
3. Log in through the HTTPS web app as Admin and as an Area Manager; verify JWT authentication succeeds and `/dashboard`, `/reports`, `/checklists`, `/composer`, `/checkpoints-repo`, `/patrol-reports`, `/site-allocation`, `/routes`, `/tracking-control`, `/attendance`, and `/analytics` load with no console errors.
4. Confirm an Area Manager cannot query another branch's records (`403`) and Sign Out clears `access_token` / `user` from storage.
5. Confirm Field Officer mobile client compatibility (`/v1/auth/login` signed JWT + `Authorization: Bearer <jwt>` header).

---

## 14. Backup Requirements (Before Any AWS Deployment)

```bash
cd /home/ubuntu/Vigilo_Area_Manager
git rev-parse HEAD > ~/last_deploy_sha.txt
cp am_backend/.env ~/am_backend.env.bak
tar -czf ~/am_frontend_dist_bak.tgz -C am_frontend dist
tar -czf ~/am_uploads_bak.tgz -C am_backend uploads
```
(Also verify RDS automated snapshot / pre-deploy snapshot status before touching application code.)

---

## 15. Rollback Procedure

1. Restore previous commit and backed-up runtime files:
   ```bash
   cd /home/ubuntu/Vigilo_Area_Manager
   git checkout $(cat ~/last_deploy_sha.txt)
   cp ~/am_backend.env.bak am_backend/.env
   rm -rf am_frontend/dist && tar -xzf ~/am_frontend_dist_bak.tgz -C am_frontend
   ```
2. Reinstall prior Python dependencies if needed (`pip install -r am_backend/requirements.txt`) and restart PM2:
   ```bash
   pm2 restart vigilo-am-backend --update-env
   ```
3. Re-verify `/health` and web login. **Do not run destructive rollback SQL scripts against production.**

---

## 16. Database Protection Requirements

- **Never** execute `am_backend/migrations/001_rollback_field_officer_tour_tables.sql` against production.
- **Never** run `run_staging_migration.py` against RDS (it contains a hard safety gate rejecting `rds.amazonaws.com` and `qr_digital_attendance`).
- No SQLAlchemy `create_all()` or `drop_all()` calls exist at startup; all production schema changes require separate backup, change review, and explicit maintenance-window approval.
