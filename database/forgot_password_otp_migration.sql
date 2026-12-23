-- JalSankalp password recovery support.
-- Run this against the existing jalsankalp_db database. It adds one table only.
-- Existing users, roles, complaints and all existing records are preserved.

USE jalsankalp_db;

CREATE TABLE IF NOT EXISTS password_reset_otps (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  email VARCHAR(150) NOT NULL,
  otp_hash VARCHAR(100) NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  resend_after DATETIME NOT NULL,
  reset_token_hash CHAR(64) NULL,
  verified_at DATETIME NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_password_reset_email_created (email, created_at),
  INDEX idx_password_reset_user_active (user_id, used_at, id),
  CONSTRAINT fk_password_reset_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

SELECT 'JalSankalp password reset table is ready.' AS result;
