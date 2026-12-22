
-- ==========================================
-- JALSANKALP DATABASE QUERY COLLECTION
-- Part A: Database and Existing Tables
-- ==========================================

CREATE DATABASE IF NOT EXISTS jalsankalp_db;

USE jalsankalp_db;

-- Show all tables
SHOW TABLES;

-- Check table structures
DESCRIBE users;
DESCRIBE complaints;
DESCRIBE departments;
DESCRIBE categories;

-- Check existing users
SELECT * FROM users;

-- Check existing complaints
SELECT * FROM complaints;

-- Check departments
SELECT * FROM departments;

-- Check categories
SELECT * FROM categories;

-- Check database name
SELECT DATABASE();

-- Check MySQL version
SELECT VERSION();
