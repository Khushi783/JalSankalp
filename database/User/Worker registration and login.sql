
-- ==========================================
-- PART B: USER AND WORKER REGISTRATION
-- ==========================================

-- Check registered users
SELECT
    user_id,
    full_name,
    email,
    phone,
    role
FROM users;

-- Find user during login
-- Backend must compare the entered password
-- with the stored bcrypt hash.
SELECT
    user_id,
    full_name,
    email,
    password,
    role
FROM users
WHERE email = 'user@example.com';

-- Find all workers
SELECT
    user_id,
    full_name,
    email,
    phone,
    role
FROM users
WHERE role = 'worker';

-- Find all admins
SELECT
    user_id,
    full_name,
    email,
    role
FROM users
WHERE role = 'admin';

-- Find all citizens
SELECT
    user_id,
    full_name,
    email,
    role
FROM users
WHERE role = 'user';

-- Update profile
UPDATE users
SET
    full_name = 'Updated Name',
    phone = '9876543210',
    address = 'Updated Address'
WHERE user_id = 1;
