-- Fix for: ER_NO_SUCH_TABLE Table 'jalsankalp_db.reminder_events' doesn't exist
-- Run this file in MySQL Workbench after selecting jalsankalp_db.
-- Safe to run more than once; it does not delete or modify existing complaint data.

USE jalsankalp_db;

CREATE TABLE IF NOT EXISTS reminder_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL,
  user_id INT NOT NULL,
  reminder_code VARCHAR(32) NOT NULL,
  sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reminder_event (complaint_id, user_id, reminder_code),
  INDEX idx_reminder_events_user (user_id),
  CONSTRAINT fk_reminder_event_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_reminder_event_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Confirm the table now exists.
SHOW TABLES LIKE 'reminder_events';
DESCRIBE reminder_events;
