
-- ==========================================
-- PART D: WORKER DEPARTMENT MAPPING
-- ==========================================

CREATE TABLE IF NOT EXISTS worker_departments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    worker_id INT NOT NULL,
    department_id INT NOT NULL,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_worker_department
        (worker_id, department_id),
    FOREIGN KEY (worker_id)
        REFERENCES users(user_id),
    FOREIGN KEY (department_id)
        REFERENCES departments(department_id)
);

-- Assign worker to department
INSERT INTO worker_departments
(worker_id, department_id)
VALUES (2, 1);

-- Show department-wise workers
SELECT
    d.department_name,
    u.full_name AS worker_name,
    u.email
FROM worker_departments wd
JOIN departments d
    ON wd.department_id = d.department_id
JOIN users u
    ON wd.worker_id = u.user_id
WHERE u.role = 'worker';

-- Count workers in each department
SELECT
    d.department_name,
    COUNT(wd.worker_id) AS total_workers
FROM departments d
LEFT JOIN worker_departments wd
    ON d.department_id = wd.department_id
GROUP BY d.department_id, d.department_name;
