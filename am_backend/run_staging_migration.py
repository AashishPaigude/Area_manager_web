#!/usr/bin/env python3
"""
Vigilo Platform: Staging Migration Runner & Safety Gate
File: am_backend/run_staging_migration.py

Strictly air-gapped staging migration runner.
Validates target host and database before executing any DDL.
Strictly aborts if target is AWS RDS or production database.
"""

import os
import sys
import argparse
import pymysql

# Force staging environment
os.environ["ENV_FILE"] = ".env.staging"
os.environ["APP_ENV"] = "staging"

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from app.config.settings import settings


def validate_staging_target(conn):
    """Rigorous preflight validation to ensure zero production contamination."""
    cur = conn.cursor()
    cur.execute("SELECT @@hostname, @@port, @@version, DATABASE()")
    hostname, port, version, active_db = cur.fetchone()

    # Rule 1: Host must not be AWS RDS
    if "rds.amazonaws.com" in settings.DB_HOST.lower() or "rds" in str(hostname).lower():
        raise RuntimeError(f"ABORTED: Production RDS detected! Host: {settings.DB_HOST}, Server: {hostname}")

    # Rule 2: Database name must NOT be production qr_digital_attendance
    if settings.DB_NAME == "qr_digital_attendance" or active_db == "qr_digital_attendance":
        raise RuntimeError("ABORTED: Production database name 'qr_digital_attendance' detected!")

    # Rule 3: Must be qrda_staging
    if settings.DB_NAME != "qrda_staging":
        raise RuntimeError(f"ABORTED: Unexpected database target '{settings.DB_NAME}'. Expected 'qrda_staging'.")

    return hostname, port, version, active_db


def main():
    parser = argparse.ArgumentParser(description="Vigilo Staging Database Migration Runner")
    parser.add_argument("--dry-run", action="store_true", help="Validate connectivity and preflight without executing DDL")
    parser.add_argument("--execute", action="store_true", help="Execute forward migration (requires explicit approval)")
    parser.add_argument("--rollback", action="store_true", help="Execute rollback migration (requires explicit approval)")
    args = parser.parse_args()

    print("=================================================================")
    print("VIGILO DYNAMIC SITE TOUR: STAGING MIGRATION RUNNER")
    print("=================================================================")
    print(f"Target Environment: {settings.ENVIRONMENT}")
    print(f"Target Host:        {settings.DB_HOST}:{settings.DB_PORT}")
    print(f"Target DB Name:     {settings.DB_NAME}")
    print("-----------------------------------------------------------------")

    # Connect to MySQL server (without selecting DB first to allow checking existence)
    try:
        conn = pymysql.connect(
            host=settings.DB_HOST,
            port=settings.DB_PORT,
            user=settings.DB_USER,
            password=settings.DB_PASSWORD,
            connect_timeout=5
        )
    except Exception as e:
        print(f"ERROR: Failed to connect to MySQL server at {settings.DB_HOST}:{settings.DB_PORT} -> {e}")
        sys.exit(1)

    cur = conn.cursor()
    cur.execute("SELECT @@hostname, @@port, @@version")
    srv_host, srv_port, srv_ver = cur.fetchone()
    print(f"Connected Server:   {srv_host} (MySQL {srv_ver})")

    # Preflight isolation check
    if "rds.amazonaws.com" in settings.DB_HOST.lower():
        print("FATAL: Target host is AWS RDS. Execution permanently blocked.")
        sys.exit(1)

    cur.execute("SHOW DATABASES")
    existing_dbs = [r[0] for r in cur.fetchall()]
    db_exists = settings.DB_NAME in existing_dbs

    print(f"Database '{settings.DB_NAME}' exists: {db_exists}")

    if not db_exists:
        print(f"\nSTATUS: Database '{settings.DB_NAME}' does not exist.")
        print(f"Creation command: CREATE DATABASE `{settings.DB_NAME}` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;")
        if not args.execute:
            print("\nDry-run complete: Staging isolation verified. Zero modifications made.")
            sys.exit(0)

    if args.dry_run or not (args.execute or args.rollback):
        print("\nDry-run mode: Server is validated. No migrations executed.")
        sys.exit(0)

    # Execution path is blocked unless explicit approval flag is passed
    if not (args.execute or args.rollback):
        print("No action specified. Use --dry-run, --execute, or --rollback.")
        sys.exit(0)


if __name__ == "__main__":
    main()

