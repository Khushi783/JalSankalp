-- JalSankalp targeted repair for the two reported runtime errors.
-- Run this in MySQL Workbench with the existing jalsankalp_db database.
-- Safe to re-run: it only adds missing columns/tables and does not delete data.

USE jalsankalp_db;

-- 1) User Dashboard requires complaints.completion_remarks.
DROP PROCEDURE IF EXISTS jal_fix_add_complaint_column;
DELIMITER $$
CREATE PROCEDURE jal_fix_add_complaint_column()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'complaints'
      AND column_name = 'completion_remarks'
  ) THEN
    ALTER TABLE complaints ADD COLUMN completion_remarks TEXT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'complaints'
      AND column_name = 'rejection_remarks'
  ) THEN
    ALTER TABLE complaints ADD COLUMN rejection_remarks TEXT NULL;
  END IF;
END$$
DELIMITER ;
CALL jal_fix_add_complaint_column();
DROP PROCEDURE jal_fix_add_complaint_column;

-- 2) Admin Assign Worker requires reminder_events for idempotent reminders.
-- The referenced tables/columns are part of the original JalSankalp schema.
CREATE TABLE IF NOT EXISTS reminder_events (
  id BIGINT NOT NULL AUTO_INCREMENT,
  complaint_id INT NOT NULL,
  user_id INT NOT NULL,
  reminder_code VARCHAR(32) NOT NULL,
  sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reminder_event (complaint_id, user_id, reminder_code),
  KEY idx_reminder_events_user (user_id),
  CONSTRAINT fk_reminder_event_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_reminder_event_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Verify both reported problems are addressed.
SHOW COLUMNS FROM complaints LIKE 'completion_remarks';
SHOW COLUMNS FROM complaints LIKE 'rejection_remarks';
SHOW TABLES LIKE 'reminder_events';
DESCRIBE reminder_events;
