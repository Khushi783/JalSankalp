
-- ==========================================
-- PART I: RESOLUTION VERIFICATION
-- ==========================================

-- Worker uploads proof
-- Example columns: resolution_image, status

UPDATE complaints
SET
    resolution_image = 'uploads/resolution/photo1.jpg',
    status = 'Pending Verification'
WHERE complaint_id = 1;

-- Admin verifies proof
UPDATE complaints
SET
    status = 'Resolved'
WHERE complaint_id = 1
AND resolution_image IS NOT NULL;

-- Find complaints waiting for verification
SELECT *
FROM complaints
WHERE status = 'Pending Verification';

-- Find resolved complaints
SELECT *
FROM complaints
WHERE status = 'Resolved';
