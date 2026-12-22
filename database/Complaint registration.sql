
-- ==========================================
-- PART E: COMPLAINTS
-- ==========================================

-- View all complaints
SELECT * FROM complaints;

-- View complaints by priority
-- Assumes priority column exists
SELECT *
FROM complaints
ORDER BY
    CASE priority
        WHEN 'High' THEN 1
        WHEN 'Medium' THEN 2
        WHEN 'Low' THEN 3
        ELSE 4
    END;

-- ==========================================
-- PART F: WORKER ASSIGNMENT
-- ==========================================

-- Example only: assumes these columns exist
-- assigned_worker_id, assigned_at

UPDATE complaints
SET
    assigned_worker_id = 2,
    assigned_at = NOW(),
    status = 'Assigned'
WHERE complaint_id = 1;

-- See assigned tasks
SELECT *
FROM complaints
WHERE assigned_worker_id = 2;

-- ==========================================
-- PART G: DEADLINE
-- ==========================================

-- Admin selects 15 or 21 days
-- Assumes deadline_days and deadline_at columns

UPDATE complaints
SET
    deadline_days = 15,
    deadline_at = DATE_ADD(NOW(), INTERVAL 15 DAY)
WHERE complaint_id = 1;

-- Find overdue tasks
SELECT *
FROM complaints
WHERE deadline_at < NOW()
AND status NOT IN ('Resolved', 'Rejected');

-- Find tasks due within 2 days
SELECT *
FROM complaints
WHERE deadline_at BETWEEN NOW()
AND DATE_ADD(NOW(), INTERVAL 2 DAY)
AND status NOT IN ('Resolved', 'Rejected');

-- ==========================================
-- PART H: WORKER TASK STATUS
-- ==========================================

UPDATE complaints
SET status = 'In Progress'
WHERE complaint_id = 1;

-- Worker completion photo must be uploaded
-- and admin must verify it before Resolved.
