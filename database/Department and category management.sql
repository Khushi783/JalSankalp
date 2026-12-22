
-- ==========================================
-- PART C: DEPARTMENTS AND CATEGORIES
-- ==========================================

-- View departments
SELECT * FROM departments;

-- View categories with department names
SELECT
    c.category_id,
    c.category_name,
    d.department_name
FROM categories c
JOIN departments d
    ON c.department_id = d.department_id;

-- Add department
INSERT INTO departments (department_name)
VALUES ('Water Supply Department');

-- Add category
INSERT INTO categories (category_name, department_id)
VALUES ('Water Leakage', 1);

-- Update department
UPDATE departments
SET department_name = 'Water Management Department'
WHERE department_id = 1;

-- Delete category (only if it is not being used)
DELETE FROM categories
WHERE category_id = 1;
