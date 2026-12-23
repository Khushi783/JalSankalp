-- JalSankalp upgrade for the existing MySQL database.
-- Run this ONCE in MySQL Workbench after selecting jalsankalp_db.
-- It keeps existing users and complaints; it adds missing workflow structures.

USE jalsankalp_db;

-- Expand roles/statuses without changing existing rows.
ALTER TABLE users MODIFY role ENUM('user','admin','worker') NOT NULL DEFAULT 'user';
ALTER TABLE complaints MODIFY status ENUM('Pending','Assigned','In Progress','Pending Verification','Resolved','Rejected') NOT NULL DEFAULT 'Pending';

-- Add missing complaint workflow columns only when they do not already exist.
DROP PROCEDURE IF EXISTS jal_add_column_if_missing;
DELIMITER $$
CREATE PROCEDURE jal_add_column_if_missing(IN table_name_arg VARCHAR(64), IN column_name_arg VARCHAR(64), IN column_definition_arg TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = table_name_arg AND column_name = column_name_arg
  ) THEN
    SET @jal_sql = CONCAT('ALTER TABLE `', table_name_arg, '` ADD COLUMN `', column_name_arg, '` ', column_definition_arg);
    PREPARE jal_stmt FROM @jal_sql;
    EXECUTE jal_stmt;
    DEALLOCATE PREPARE jal_stmt;
  END IF;
END$$
DELIMITER ;

CALL jal_add_column_if_missing('complaints','assigned_worker_id','INT NULL');
CALL jal_add_column_if_missing('complaints','assigned_at','DATETIME NULL');
CALL jal_add_column_if_missing('complaints','priority',"ENUM('High','Medium','Low') NOT NULL DEFAULT 'Medium'");
CALL jal_add_column_if_missing('complaints','deadline_days','INT NULL');
CALL jal_add_column_if_missing('complaints','deadline_at','DATETIME NULL');
CALL jal_add_column_if_missing('complaints','resolution_image','VARCHAR(255) NULL');
CALL jal_add_column_if_missing('complaints','verified_by','INT NULL');
CALL jal_add_column_if_missing('complaints','verified_at','DATETIME NULL');
DROP PROCEDURE jal_add_column_if_missing;

CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  description TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description TEXT NULL,
  department_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_category_department (name, department_id),
  CONSTRAINT fk_categories_department FOREIGN KEY (department_id) REFERENCES departments(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS worker_departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL,
  department_id INT NOT NULL,
  assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_worker_department (worker_id, department_id),
  CONSTRAINT fk_worker_departments_user FOREIGN KEY (worker_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_worker_departments_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS complaint_reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL,
  user_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  image VARCHAR(255) NULL,
  address VARCHAR(255) NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_complaint_reports_user (user_id),
  INDEX idx_complaint_reports_complaint (complaint_id),
  CONSTRAINT fk_complaint_reports_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_complaint_reports_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  notification_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  complaint_id INT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  notification_type VARCHAR(50) NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notifications_user_created (user_id, created_at),
  INDEX idx_notifications_overdue (complaint_id, notification_type, created_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS worker_locations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL,
  worker_id INT NOT NULL,
  latitude DOUBLE NOT NULL,
  longitude DOUBLE NOT NULL,
  is_sharing BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_worker_location_complaint (complaint_id),
  CONSTRAINT fk_worker_locations_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_worker_locations_user FOREIGN KEY (worker_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Helpful indexes, created only when missing so this script can be re-run.
DROP PROCEDURE IF EXISTS jal_add_index_if_missing;
DELIMITER $$
CREATE PROCEDURE jal_add_index_if_missing(IN table_name_arg VARCHAR(64), IN index_name_arg VARCHAR(64), IN index_definition_arg TEXT)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.statistics
    WHERE table_schema = DATABASE() AND table_name = table_name_arg AND index_name = index_name_arg) THEN
    SET @jal_sql = CONCAT('CREATE INDEX `', index_name_arg, '` ON `', table_name_arg, '` ', index_definition_arg);
    PREPARE jal_stmt FROM @jal_sql;
    EXECUTE jal_stmt;
    DEALLOCATE PREPARE jal_stmt;
  END IF;
END$$
DELIMITER ;
CALL jal_add_index_if_missing('complaints','idx_complaints_worker_status','(assigned_worker_id, status)');
CALL jal_add_index_if_missing('complaints','idx_complaints_deadline','(deadline_at, status)');
DROP PROCEDURE jal_add_index_if_missing;

SELECT 'JalSankalp MySQL upgrade completed. Existing rows were not deleted.' AS result;

-- Additional workflow fields for completion proof and officer feedback.
DROP PROCEDURE IF EXISTS jal_add_column_if_missing;
DELIMITER $$
CREATE PROCEDURE jal_add_column_if_missing(IN table_name_arg VARCHAR(64), IN column_name_arg VARCHAR(64), IN column_definition_arg TEXT)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = table_name_arg AND column_name = column_name_arg) THEN
    SET @jal_sql = CONCAT('ALTER TABLE `', table_name_arg, '` ADD COLUMN `', column_name_arg, '` ', column_definition_arg);
    PREPARE jal_stmt FROM @jal_sql; EXECUTE jal_stmt; DEALLOCATE PREPARE jal_stmt;
  END IF;
END$$
DELIMITER ;
CALL jal_add_column_if_missing('complaints','completion_remarks','TEXT NULL');
CALL jal_add_column_if_missing('complaints','rejection_remarks','TEXT NULL');
DROP PROCEDURE jal_add_column_if_missing;

CREATE TABLE IF NOT EXISTS complaint_status_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL,
  previous_status VARCHAR(40) NULL,
  new_status VARCHAR(40) NOT NULL,
  changed_by INT NULL,
  remarks TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_status_history_complaint_created (complaint_id, created_at),
  CONSTRAINT fk_status_history_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_status_history_user FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Unique reminder event rows make the hourly scheduler idempotent.
CREATE TABLE IF NOT EXISTS reminder_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL,
  user_id INT NOT NULL,
  reminder_code VARCHAR(32) NOT NULL,
  sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reminder_event (complaint_id, user_id, reminder_code),
  CONSTRAINT fk_reminder_event_complaint FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
  CONSTRAINT fk_reminder_event_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Default department/category mappings are inserted only when missing.
INSERT IGNORE INTO departments (name, description) VALUES
('Water Supply', 'Water leakage, shortage and pipeline maintenance.'),
('Water Quality', 'Water contamination and quality-related complaints.'),
('Drainage', 'Drainage and wastewater-related complaints.');
INSERT INTO categories (name, description, department_id)
SELECT seed.name, seed.description, d.id
FROM (
  SELECT 'Water Leakage' AS name, 'Leakage in public water lines or connections.' AS description, 'Water Supply' AS department_name UNION ALL
  SELECT 'Water Shortage', 'Insufficient or interrupted water supply.', 'Water Supply' UNION ALL
  SELECT 'Pipeline Damage', 'Damaged or broken water pipeline.', 'Water Supply' UNION ALL
  SELECT 'Water Wastage', 'Unnecessary loss or wastage of supplied water.', 'Water Supply' UNION ALL
  SELECT 'Water Pollution', 'Suspected contamination of water.', 'Water Quality' UNION ALL
  SELECT 'Drainage Issues', 'Blocked or overflowing drainage.', 'Drainage' UNION ALL
  SELECT 'Other', 'Other water-related complaint.', 'Water Supply'
) seed JOIN departments d ON d.name = seed.department_name
WHERE NOT EXISTS (SELECT 1 FROM categories c WHERE c.name = seed.name AND c.department_id = d.id);

INSERT INTO complaint_status_history (complaint_id, previous_status, new_status, changed_by, remarks)
SELECT c.id, NULL, c.status, c.user_id, 'Imported current status when JalSankalp timeline was enabled.'
FROM complaints c
WHERE NOT EXISTS (SELECT 1 FROM complaint_status_history h WHERE h.complaint_id = c.id);

-- Add missing complaint ownership/verification foreign keys without duplicating constraints.
DROP PROCEDURE IF EXISTS jal_add_fk_if_missing;
DELIMITER $$
CREATE PROCEDURE jal_add_fk_if_missing(IN constraint_name_arg VARCHAR(64), IN alter_clause_arg TEXT)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_schema = DATABASE() AND table_name = 'complaints' AND constraint_name = constraint_name_arg) THEN
    SET @jal_sql = CONCAT('ALTER TABLE complaints ', alter_clause_arg);
    PREPARE jal_stmt FROM @jal_sql; EXECUTE jal_stmt; DEALLOCATE PREPARE jal_stmt;
  END IF;
END$$
DELIMITER ;
CALL jal_add_fk_if_missing('fk_complaints_assigned_worker', 'ADD CONSTRAINT fk_complaints_assigned_worker FOREIGN KEY (assigned_worker_id) REFERENCES users(id) ON DELETE SET NULL');
CALL jal_add_fk_if_missing('fk_complaints_verified_by', 'ADD CONSTRAINT fk_complaints_verified_by FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL');
DROP PROCEDURE jal_add_fk_if_missing;

DROP PROCEDURE IF EXISTS jal_add_index_if_missing;
DELIMITER $$
CREATE PROCEDURE jal_add_index_if_missing(IN table_name_arg VARCHAR(64), IN index_name_arg VARCHAR(64), IN index_definition_arg TEXT)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = table_name_arg AND index_name = index_name_arg) THEN
    SET @jal_sql = CONCAT('CREATE INDEX `', index_name_arg, '` ON `', table_name_arg, '` ', index_definition_arg);
    PREPARE jal_stmt FROM @jal_sql; EXECUTE jal_stmt; DEALLOCATE PREPARE jal_stmt;
  END IF;
END$$
DELIMITER ;
CALL jal_add_index_if_missing('complaints','idx_complaints_priority_status','(priority, status)');
CALL jal_add_index_if_missing('complaints','idx_complaints_category','(category)');
DROP PROCEDURE jal_add_index_if_missing;

SELECT 'JalSankalp workflow tables and fields are ready.' AS result;

-- Verification: these should return the required columns and tables.
SHOW COLUMNS FROM complaints WHERE Field IN ('assigned_worker_id','assigned_at','priority','deadline_days','deadline_at','completion_remarks','rejection_remarks','resolution_image','verified_by','verified_at');
SHOW TABLES WHERE Tables_in_jalsankalp_db IN ('complaint_reports','departments','categories','worker_departments','notifications','worker_locations','complaint_status_history','reminder_events');
