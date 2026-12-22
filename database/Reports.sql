
-- ==========================================
-- PART K: ADMIN REPORTS
-- ==========================================

-- Total complaints
SELECT COUNT(*) AS total_complaints
FROM complaints;

-- Status-wise complaints
SELECT status, COUNT(*) AS total
FROM complaints
GROUP BY status;

-- Department-wise complaints
SELECT
    d.department_name,
    COUNT(c.complaint_id) AS total_complaints
FROM departments d
LEFT JOIN categories cat
    ON cat.department_id = d.department_id
LEFT JOIN complaints c
    ON c.category_id = cat.category_id
GROUP BY d.department_id, d.department_name;

-- Worker-wise assigned tasks
SELECT
    u.full_name,
    COUNT(c.complaint_id) AS assigned_tasks
FROM users u
LEFT JOIN complaints c
    ON c.assigned_worker_id = u.user_id
WHERE u.role = 'worker'
GROUP BY u.user_id, u.full_name;

-- Priority-wise complaint count
SELECT priority, COUNT(*) AS total
FROM complaints
GROUP BY priority;

-- Overdue complaints
SELECT *
FROM complaints
WHERE deadline_at < NOW()
AND status NOT IN ('Resolved', 'Rejected');
