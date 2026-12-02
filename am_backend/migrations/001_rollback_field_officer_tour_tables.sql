-- ============================================================================
-- VIGILO PLATFORM: DYNAMIC FIELD OFFICER TOUR & CHECKLIST MANAGEMENT MODULE
-- Rollback Migration Script: 001_rollback_field_officer_tour_tables.sql
-- Database: MySQL 8.0+
-- ============================================================================
-- NOTE: Drops the eight FIELD_OFFICER_ tables in strict reverse dependency order.
-- Preserves database foreign key integrity checks at all times.
-- Leaves all existing guard patrol, employee, site, branch, and visit tables untouched.
-- ============================================================================

DROP TABLE IF EXISTS `FIELD_OFFICER_NOTIFICATION_OUTBOX`;
DROP TABLE IF EXISTS `FIELD_OFFICER_TOUR_RESPONSES`;
DROP TABLE IF EXISTS `FIELD_OFFICER_TOUR_CHECKPOINT_VISITS`;
DROP TABLE IF EXISTS `FIELD_OFFICER_TOUR_VISITS`;
DROP TABLE IF EXISTS `FIELD_OFFICER_TOUR_ASSIGNMENTS`;
DROP TABLE IF EXISTS `FIELD_OFFICER_TOUR_QUESTIONS`;
DROP TABLE IF EXISTS `FIELD_OFFICER_TOUR_CHECKPOINTS`;
DROP TABLE IF EXISTS `FIELD_OFFICER_TOURS`;
