-- ============================================================================
-- VIGILO PLATFORM: DYNAMIC FIELD OFFICER TOUR & CHECKLIST MANAGEMENT MODULE
-- Forward Migration Script: 001_create_field_officer_tour_tables.sql
-- Database: MySQL 8.0+
-- Collation: utf8mb4_0900_ai_ci
-- ============================================================================
-- NOTE: Strictly forward-only. Creates eight independent tables prefixed with
-- FIELD_OFFICER_. Preserves database foreign key integrity checks at all times.
-- Includes preflight validation to prevent silent skipping or schema divergence.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- PREFLIGHT VALIDATION
-- Verifies that none of the 8 tables exist with partial or mismatched schemas.
-- Uses a collision-proof, uniquely namespaced routine name.
-- Aborts immediately if any target table already exists in the current database.
-- NOTE: Does NOT use DROP PROCEDURE IF EXISTS before CREATE. An existing routine
-- with the same name must halt the migration with an error, not be overwritten.
-- ----------------------------------------------------------------------------
DELIMITER $$
CREATE PROCEDURE `_vigilo_preflight_field_officer_tour_module_v1`()
BEGIN
  DECLARE existing_count INT DEFAULT 0;
  SELECT COUNT(*) INTO existing_count
  FROM information_schema.tables
  WHERE table_schema = DATABASE()
    AND table_name IN (
      'FIELD_OFFICER_TOURS',
      'FIELD_OFFICER_TOUR_CHECKPOINTS',
      'FIELD_OFFICER_TOUR_QUESTIONS',
      'FIELD_OFFICER_TOUR_ASSIGNMENTS',
      'FIELD_OFFICER_TOUR_VISITS',
      'FIELD_OFFICER_TOUR_CHECKPOINT_VISITS',
      'FIELD_OFFICER_TOUR_RESPONSES',
      'FIELD_OFFICER_NOTIFICATION_OUTBOX'
    );
  IF existing_count > 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Migration preflight check failed: One or more FIELD_OFFICER_* tables already exist. Aborting migration to prevent schema divergence.';
  END IF;
END$$
DELIMITER ;
CALL `_vigilo_preflight_field_officer_tour_module_v1`();
DROP PROCEDURE `_vigilo_preflight_field_officer_tour_module_v1`;

-- ----------------------------------------------------------------------------
-- 1. FIELD_OFFICER_TOURS (Tour Template Header)
-- ----------------------------------------------------------------------------
CREATE TABLE `FIELD_OFFICER_TOURS` (
  `oid` bigint NOT NULL AUTO_INCREMENT,
  `branch_oid` bigint NOT NULL,
  `tour_code` varchar(50) NOT NULL,
  `tour_name` varchar(150) NOT NULL,
  `description` text,
  `estimated_duration_minutes` int NOT NULL DEFAULT '60',
  `is_mandatory` tinyint(1) NOT NULL DEFAULT '1',
  `allow_ad_hoc_execution` tinyint(1) NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_by_employee_oid` bigint NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` datetime DEFAULT NULL,
  `v_branch_tour_code` varchar(80) GENERATED ALWAYS AS (
    IF(`deleted_at` IS NULL, CONCAT(`branch_oid`, '_', `tour_code`), NULL)
  ) STORED,
  PRIMARY KEY (`oid`),
  UNIQUE KEY `uq_fot_branch_tour_code` (`v_branch_tour_code`),
  UNIQUE KEY `uq_fot_oid_branch` (`oid`, `branch_oid`),
  KEY `idx_fot_branch` (`branch_oid`),
  KEY `idx_fot_active` (`is_active`, `deleted_at`),
  KEY `idx_fot_created_by` (`created_by_employee_oid`),
  CONSTRAINT `fk_fot_branch` FOREIGN KEY (`branch_oid`) REFERENCES `BRANCH` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fot_created_by` FOREIGN KEY (`created_by_employee_oid`) REFERENCES `EMPLOYEE` (`oid`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 2. FIELD_OFFICER_TOUR_CHECKPOINTS (Checkpoints under Tour)
-- ----------------------------------------------------------------------------
CREATE TABLE `FIELD_OFFICER_TOUR_CHECKPOINTS` (
  `oid` bigint NOT NULL AUTO_INCREMENT,
  `tour_oid` bigint NOT NULL,
  `checkpoint_name` varchar(150) NOT NULL,
  `description` text,
  `sequence_order` int NOT NULL,
  `is_mandatory` tinyint(1) NOT NULL DEFAULT '1',
  `verification_mode` enum('GPS_ONLY', 'QR_ONLY', 'GPS_OR_QR', 'GPS_AND_QR') NOT NULL DEFAULT 'GPS_ONLY',
  `target_latitude` decimal(10,8) DEFAULT NULL,
  `target_longitude` decimal(11,8) DEFAULT NULL,
  `geofence_radius_meters` int NOT NULL DEFAULT '50',
  `qr_code_value` varchar(100) DEFAULT NULL,
  `qr_secret_key_encrypted` varchar(255) DEFAULT NULL,
  `qr_rotation_interval_seconds` int DEFAULT '30',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` datetime DEFAULT NULL,
  `v_active_checkpoint_seq` varchar(80) GENERATED ALWAYS AS (
    IF(`is_active` = 1 AND `deleted_at` IS NULL, CONCAT(`tour_oid`, '_', `sequence_order`), NULL)
  ) STORED,
  PRIMARY KEY (`oid`),
  UNIQUE KEY `uq_fotc_tour_active_seq` (`v_active_checkpoint_seq`),
  KEY `idx_fotc_tour` (`tour_oid`),
  KEY `idx_fotc_active` (`is_active`, `deleted_at`),
  CONSTRAINT `fk_fotc_tour` FOREIGN KEY (`tour_oid`) REFERENCES `FIELD_OFFICER_TOURS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `chk_fotc_gps_coords` CHECK (
    (`verification_mode` = 'QR_ONLY') OR 
    (`target_latitude` IS NOT NULL AND `target_longitude` IS NOT NULL)
  ),
  CONSTRAINT `chk_fotc_qr_val` CHECK (
    (`verification_mode` = 'GPS_ONLY') OR 
    (`qr_code_value` IS NOT NULL OR `qr_secret_key_encrypted` IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 3. FIELD_OFFICER_TOUR_QUESTIONS (Questions under Checkpoint)
-- ----------------------------------------------------------------------------
CREATE TABLE `FIELD_OFFICER_TOUR_QUESTIONS` (
  `oid` bigint NOT NULL AUTO_INCREMENT,
  `checkpoint_oid` bigint NOT NULL,
  `question_text` varchar(500) NOT NULL,
  `sequence_order` int NOT NULL,
  `response_type` enum('YES_NO', 'SATISFACTORY_UNSATISFACTORY', 'RATING', 'TEXT', 'MULTIPLE_CHOICE') NOT NULL DEFAULT 'YES_NO',
  `options_json` json DEFAULT NULL,
  `is_mandatory` tinyint(1) NOT NULL DEFAULT '1',
  `is_critical` tinyint(1) NOT NULL DEFAULT '0',
  `failure_values_json` json DEFAULT NULL,
  `photo_required` tinyint(1) NOT NULL DEFAULT '0',
  `min_photos` int NOT NULL DEFAULT '0',
  `max_photos` int NOT NULL DEFAULT '3',
  `comment_required_on_failure` tinyint(1) NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` datetime DEFAULT NULL,
  `v_active_question_seq` varchar(80) GENERATED ALWAYS AS (
    IF(`is_active` = 1 AND `deleted_at` IS NULL, CONCAT(`checkpoint_oid`, '_', `sequence_order`), NULL)
  ) STORED,
  PRIMARY KEY (`oid`),
  UNIQUE KEY `uq_fotq_checkpoint_active_seq` (`v_active_question_seq`),
  UNIQUE KEY `uq_fotq_oid_checkpoint` (`oid`, `checkpoint_oid`),
  KEY `idx_fotq_checkpoint` (`checkpoint_oid`),
  KEY `idx_fotq_active` (`is_active`, `deleted_at`),
  CONSTRAINT `fk_fotq_checkpoint` FOREIGN KEY (`checkpoint_oid`) REFERENCES `FIELD_OFFICER_TOUR_CHECKPOINTS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `chk_fotq_photo_limits` CHECK (`min_photos` <= `max_photos` AND `min_photos` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 4. FIELD_OFFICER_TOUR_ASSIGNMENTS (Site-to-Tour Assignments)
-- ----------------------------------------------------------------------------
CREATE TABLE `FIELD_OFFICER_TOUR_ASSIGNMENTS` (
  `oid` bigint NOT NULL AUTO_INCREMENT,
  `site_oid` bigint NOT NULL,
  `tour_oid` bigint NOT NULL,
  `branch_oid` bigint NOT NULL,
  `tour_sequence` int NOT NULL DEFAULT '1',
  `assignment_frequency` enum('EVERY_VISIT', 'DAILY', 'WEEKLY', 'FORTNIGHTLY', 'MONTHLY', 'ON_DEMAND') NOT NULL DEFAULT 'EVERY_VISIT',
  `status` enum('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `created_by_employee_oid` bigint NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` datetime DEFAULT NULL,
  `v_active_site_tour` varchar(80) GENERATED ALWAYS AS (
    IF(`status` = 'ACTIVE' AND `deleted_at` IS NULL, CONCAT(`site_oid`, '_', `tour_oid`), NULL)
  ) STORED,
  `v_active_site_seq` varchar(80) GENERATED ALWAYS AS (
    IF(`status` = 'ACTIVE' AND `deleted_at` IS NULL, CONCAT(`site_oid`, '_', `tour_sequence`), NULL)
  ) STORED,
  PRIMARY KEY (`oid`),
  UNIQUE KEY `uq_fota_active_site_tour` (`v_active_site_tour`),
  UNIQUE KEY `uq_fota_active_site_seq` (`v_active_site_seq`),
  KEY `idx_fota_site` (`site_oid`),
  KEY `idx_fota_tour` (`tour_oid`),
  KEY `idx_fota_branch` (`branch_oid`),
  KEY `idx_fota_created_by` (`created_by_employee_oid`),
  CONSTRAINT `fk_fota_site` FOREIGN KEY (`site_oid`) REFERENCES `SITE` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fota_tour` FOREIGN KEY (`tour_oid`) REFERENCES `FIELD_OFFICER_TOURS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fota_branch` FOREIGN KEY (`branch_oid`) REFERENCES `BRANCH` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fota_tour_branch` FOREIGN KEY (`tour_oid`, `branch_oid`) REFERENCES `FIELD_OFFICER_TOURS` (`oid`, `branch_oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fota_created_by` FOREIGN KEY (`created_by_employee_oid`) REFERENCES `EMPLOYEE` (`oid`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 5. FIELD_OFFICER_TOUR_VISITS (Execution Header & Session Linkage)
-- ----------------------------------------------------------------------------
CREATE TABLE `FIELD_OFFICER_TOUR_VISITS` (
  `oid` bigint NOT NULL AUTO_INCREMENT,
  `visit_uid` varchar(64) NOT NULL,
  `tour_oid` bigint NOT NULL,
  `branch_oid` bigint NOT NULL,
  `officer_oid` bigint NOT NULL,
  `is_planned_visit` tinyint(1) NOT NULL DEFAULT '1',
  `site_oid` bigint DEFAULT NULL,
  `custom_visit_oid` bigint DEFAULT NULL,
  `planned_visit_oid` bigint DEFAULT NULL,
  `planned_site_frequency_oid` bigint DEFAULT NULL,
  `session_oid` int DEFAULT NULL,
  `execution_source` enum('MOBILE_APP', 'WEB_PORTAL') NOT NULL DEFAULT 'MOBILE_APP',
  `status` enum('IN_PROGRESS', 'COMPLETED', 'ABANDONED', 'REVIEWED') NOT NULL DEFAULT 'IN_PROGRESS',
  `started_at` datetime NOT NULL,
  `completed_at` datetime DEFAULT NULL,
  `start_latitude` decimal(10,8) DEFAULT NULL,
  `start_longitude` decimal(11,8) DEFAULT NULL,
  `completion_latitude` decimal(10,8) DEFAULT NULL,
  `completion_longitude` decimal(11,8) DEFAULT NULL,
  `tour_snapshot_json` json NOT NULL,
  `summary_notes` text,
  `total_checkpoints_count` int NOT NULL DEFAULT '0',
  `verified_checkpoints_count` int NOT NULL DEFAULT '0',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`oid`),
  UNIQUE KEY `uq_fotv_visit_uid` (`visit_uid`),
  KEY `idx_fotv_sched_lookup` (`site_oid`, `tour_oid`, `status`, `completed_at`),
  KEY `idx_fotv_custom_sched_lookup` (`custom_visit_oid`, `tour_oid`, `status`, `completed_at`),
  KEY `idx_fotv_tour` (`tour_oid`),
  KEY `idx_fotv_branch` (`branch_oid`),
  KEY `idx_fotv_officer` (`officer_oid`),
  KEY `idx_fotv_session` (`session_oid`),
  KEY `idx_fotv_status_started` (`status`, `started_at`),
  CONSTRAINT `fk_fotv_tour` FOREIGN KEY (`tour_oid`) REFERENCES `FIELD_OFFICER_TOURS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotv_branch` FOREIGN KEY (`branch_oid`) REFERENCES `BRANCH` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotv_tour_branch` FOREIGN KEY (`tour_oid`, `branch_oid`) REFERENCES `FIELD_OFFICER_TOURS` (`oid`, `branch_oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotv_officer` FOREIGN KEY (`officer_oid`) REFERENCES `EMPLOYEE` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotv_site` FOREIGN KEY (`site_oid`) REFERENCES `SITE` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotv_custom_visit` FOREIGN KEY (`custom_visit_oid`) REFERENCES `FIELD_OFFICER_NEW_CLIENT_VISITS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotv_planned_visit` FOREIGN KEY (`planned_visit_oid`) REFERENCES `FIELD_OFFICER_ASSIGNED_VISITS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotv_planned_freq` FOREIGN KEY (`planned_site_frequency_oid`) REFERENCES `FIELD_OFFICER_VISIT_FREQUENCY` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotv_session` FOREIGN KEY (`session_oid`) REFERENCES `SITE_VISIT_SESSIONS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `chk_fotv_site_xor_custom` CHECK (
    ((`site_oid` IS NOT NULL AND `custom_visit_oid` IS NULL) OR 
     (`site_oid` IS NULL AND `custom_visit_oid` IS NOT NULL))
  ),
  CONSTRAINT `chk_fotv_planned_fk` CHECK (
    (`is_planned_visit` = 1 AND `site_oid` IS NOT NULL AND `custom_visit_oid` IS NULL AND `planned_visit_oid` IS NOT NULL AND `planned_site_frequency_oid` IS NOT NULL) OR
    (`is_planned_visit` = 1 AND `site_oid` IS NULL AND `custom_visit_oid` IS NOT NULL AND `planned_visit_oid` IS NOT NULL AND `planned_site_frequency_oid` IS NULL) OR
    (`is_planned_visit` = 0 AND `planned_visit_oid` IS NULL AND `planned_site_frequency_oid` IS NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 6. FIELD_OFFICER_TOUR_CHECKPOINT_VISITS (Checkpoint Verification & GPS Audit)
-- ----------------------------------------------------------------------------
CREATE TABLE `FIELD_OFFICER_TOUR_CHECKPOINT_VISITS` (
  `oid` bigint NOT NULL AUTO_INCREMENT,
  `tour_visit_oid` bigint NOT NULL,
  `checkpoint_oid` bigint NOT NULL,
  `checkpoint_name_snapshot` varchar(150) NOT NULL,
  `sequence_order_snapshot` int NOT NULL,
  `is_mandatory_snapshot` tinyint(1) NOT NULL DEFAULT '1',
  `verification_mode_snapshot` enum('GPS_ONLY', 'QR_ONLY', 'GPS_OR_QR', 'GPS_AND_QR') NOT NULL,
  `verification_status` enum('PENDING_VERIFICATION', 'VERIFIED', 'FAILED_OUT_OF_BOUNDS', 'FAILED_INACCURATE_GPS', 'FAILED_INVALID_QR', 'FAILED_MISSING_EVIDENCE') NOT NULL DEFAULT 'PENDING_VERIFICATION',
  `attempt_count` int NOT NULL DEFAULT '0',
  `submitted_latitude` decimal(10,8) DEFAULT NULL,
  `submitted_longitude` decimal(11,8) DEFAULT NULL,
  `gps_accuracy_meters` float DEFAULT NULL,
  `calculated_distance_meters` float DEFAULT NULL,
  `qr_code_scanned` varchar(100) DEFAULT NULL,
  `failure_reason` varchar(255) DEFAULT NULL,
  `attempts_history_json` json NOT NULL DEFAULT (JSON_ARRAY()),
  `client_verified_at` datetime DEFAULT NULL,
  `server_verified_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`oid`),
  UNIQUE KEY `uq_fotcv_visit_checkpoint` (`tour_visit_oid`, `checkpoint_oid`),
  KEY `idx_fotcv_visit` (`tour_visit_oid`),
  KEY `idx_fotcv_checkpoint` (`checkpoint_oid`),
  KEY `idx_fotcv_status` (`verification_status`),
  CONSTRAINT `fk_fotcv_visit` FOREIGN KEY (`tour_visit_oid`) REFERENCES `FIELD_OFFICER_TOUR_VISITS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotcv_checkpoint` FOREIGN KEY (`checkpoint_oid`) REFERENCES `FIELD_OFFICER_TOUR_CHECKPOINTS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `chk_fotcv_attempt_count` CHECK (`attempt_count` = JSON_LENGTH(`attempts_history_json`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 7. FIELD_OFFICER_TOUR_RESPONSES (Question Responses & Evidence)
-- ----------------------------------------------------------------------------
CREATE TABLE `FIELD_OFFICER_TOUR_RESPONSES` (
  `oid` bigint NOT NULL AUTO_INCREMENT,
  `tour_visit_oid` bigint NOT NULL,
  `checkpoint_oid` bigint NOT NULL,
  `question_oid` bigint NOT NULL,
  `question_text_snapshot` varchar(500) NOT NULL,
  `response_type_snapshot` enum('YES_NO', 'SATISFACTORY_UNSATISFACTORY', 'RATING', 'TEXT', 'MULTIPLE_CHOICE') NOT NULL,
  `is_mandatory_snapshot` tinyint(1) NOT NULL DEFAULT '1',
  `is_critical_snapshot` tinyint(1) NOT NULL DEFAULT '0',
  `response_text` text,
  `rating_value` tinyint DEFAULT NULL,
  `selected_options_json` json DEFAULT NULL,
  `is_failed` tinyint(1) NOT NULL DEFAULT '0',
  `photos_json` json DEFAULT NULL,
  `notes` text,
  `server_revision` int NOT NULL DEFAULT '1',
  `submitted_at` datetime NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`oid`),
  UNIQUE KEY `uq_fotr_visit_checkpoint_question` (`tour_visit_oid`, `checkpoint_oid`, `question_oid`),
  KEY `idx_fotr_visit` (`tour_visit_oid`),
  KEY `idx_fotr_checkpoint` (`checkpoint_oid`),
  KEY `idx_fotr_question` (`question_oid`),
  CONSTRAINT `fk_fotr_visit` FOREIGN KEY (`tour_visit_oid`) REFERENCES `FIELD_OFFICER_TOUR_VISITS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotr_checkpoint` FOREIGN KEY (`checkpoint_oid`) REFERENCES `FIELD_OFFICER_TOUR_CHECKPOINTS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotr_question` FOREIGN KEY (`question_oid`) REFERENCES `FIELD_OFFICER_TOUR_QUESTIONS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fotr_question_checkpoint` FOREIGN KEY (`question_oid`, `checkpoint_oid`) REFERENCES `FIELD_OFFICER_TOUR_QUESTIONS` (`oid`, `checkpoint_oid`) ON DELETE RESTRICT,
  CONSTRAINT `chk_fotr_rating` CHECK (`rating_value` IS NULL OR (`rating_value` >= 1 AND `rating_value` <= 5))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ----------------------------------------------------------------------------
-- 8. FIELD_OFFICER_NOTIFICATION_OUTBOX (Transactional Outbox & In-App Alerts)
-- ----------------------------------------------------------------------------
CREATE TABLE `FIELD_OFFICER_NOTIFICATION_OUTBOX` (
  `oid` bigint NOT NULL AUTO_INCREMENT,
  `tour_visit_oid` bigint NOT NULL,
  `event_type` varchar(50) NOT NULL,
  `idempotency_key` varchar(150) NOT NULL,
  `recipient_user_account_oid` bigint NOT NULL,
  `notification_channel` enum('PUSH', 'SMS', 'EMAIL', 'DASHBOARD_ALERT') NOT NULL,
  `payload_json` json NOT NULL,
  `status` enum('PENDING', 'PROCESSING', 'SENT', 'FAILED') NOT NULL DEFAULT 'PENDING',
  `retry_count` int NOT NULL DEFAULT '0',
  `max_retries` int NOT NULL DEFAULT '3',
  `last_error` text DEFAULT NULL,
  `worker_id` varchar(64) DEFAULT NULL,
  `claim_token` varchar(64) DEFAULT NULL,
  `lease_expires_at` datetime DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT '0',
  `read_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sent_at` datetime DEFAULT NULL,
  PRIMARY KEY (`oid`),
  UNIQUE KEY `uq_fono_idempotency_key` (`idempotency_key`),
  KEY `idx_fono_status_lease` (`status`, `lease_expires_at`),
  KEY `idx_fono_visit` (`tour_visit_oid`),
  KEY `idx_fono_recipient_channel` (`recipient_user_account_oid`, `notification_channel`, `is_read`),
  CONSTRAINT `fk_fono_visit` FOREIGN KEY (`tour_visit_oid`) REFERENCES `FIELD_OFFICER_TOUR_VISITS` (`oid`) ON DELETE RESTRICT,
  CONSTRAINT `fk_fono_recipient` FOREIGN KEY (`recipient_user_account_oid`) REFERENCES `USER_ACCOUNT` (`oid`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
