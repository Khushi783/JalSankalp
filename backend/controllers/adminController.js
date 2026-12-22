
const db = require('../config/db');

// ==========================================
// COMPLAINT MANAGEMENT
// ==========================================

exports.allComplaints = async (req, res) => {
  const [rows] = await db.execute(`
    SELECT
      c.*,
      u.full_name AS citizen_name,
      u.phone AS citizen_phone,
      a.severity,
      a.suggested_action
    FROM complaints c
    JOIN users u ON u.id = c.user_id
    LEFT JOIN ai_analysis a ON a.id = (
      SELECT MAX(id)
      FROM ai_analysis
      WHERE complaint_id = c.id
    )
    ORDER BY c.id DESC
  `);

  res.json(rows);
};

// ==========================================
// WORKER MANAGEMENT
// ==========================================

exports.getWorkers = async (req, res) => {
  const [workers] = await db.execute(
    `SELECT id, full_name, email, phone
     FROM users
     WHERE role = 'worker'
     ORDER BY full_name`
  );

  res.json(workers);
};

exports.assignWorker = async (req, res) => {
  const complaintId = Number(req.params.complaintId);
  const workerId = Number(req.body.workerId);

  if (
    !Number.isInteger(complaintId) || complaintId <= 0 ||
    !Number.isInteger(workerId) || workerId <= 0
  ) {
    return res.status(400).json({
      message: 'Invalid complaint or worker ID.'
    });
  }

  const [workers] = await db.execute(
    "SELECT id FROM users WHERE id = ? AND role = 'worker'",
    [workerId]
  );

  if (!workers.length) {
    return res.status(404).json({
      message: 'Worker not found.'
    });
  }

  const [complaints] = await db.execute(
    'SELECT id FROM complaints WHERE id = ?',
    [complaintId]
  );

  if (!complaints.length) {
    return res.status(404).json({
      message: 'Complaint not found.'
    });
  }

  await db.execute(
    `UPDATE complaints
     SET assigned_worker_id = ?,
         assigned_at = NOW(),
         status = 'Assigned'
     WHERE id = ?`,
    [workerId, complaintId]
  );

  res.json({
    message: 'Worker assigned successfully.'
  });
};

// ==========================================
// DEPARTMENT MANAGEMENT
// ==========================================

exports.getDepartments = async (req, res) => {
  const [rows] = await db.execute(`
    SELECT
      d.*,
      COUNT(c.id) AS category_count
    FROM departments d
    LEFT JOIN categories c ON c.department_id = d.id
    GROUP BY d.id
    ORDER BY d.name
  `);

  res.json(rows);
};

exports.createDepartment = async (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();

  if (!name) {
    return res.status(400).json({
      message: 'Department name is required.'
    });
  }

  try {
    const [result] = await db.execute(
      `INSERT INTO departments (name, description)
       VALUES (?, ?)`,
      [name, description || null]
    );

    res.status(201).json({
      message: 'Department added successfully.',
      id: result.insertId
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'Department already exists.'
      });
    }
    throw err;
  }
};

exports.updateDepartment = async (req, res) => {
  const id = Number(req.params.id);
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();

  if (!Number.isInteger(id) || id <= 0 || !name) {
    return res.status(400).json({
      message: 'Valid department ID and name are required.'
    });
  }

  try {
    const [result] = await db.execute(
      `UPDATE departments
       SET name = ?, description = ?
       WHERE id = ?`,
      [name, description || null, id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        message: 'Department not found.'
      });
    }

    res.json({
      message: 'Department updated successfully.'
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'Department name already exists.'
      });
    }
    throw err;
  }
};

exports.deleteDepartment = async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      message: 'Invalid department ID.'
    });
  }

  const [categories] = await db.execute(
    'SELECT id FROM categories WHERE department_id = ? LIMIT 1',
    [id]
  );

  if (categories.length) {
    return res.status(409).json({
      message: 'Delete or move this department’s categories first.'
    });
  }

  const [result] = await db.execute(
    'DELETE FROM departments WHERE id = ?',
    [id]
  );

  if (!result.affectedRows) {
    return res.status(404).json({
      message: 'Department not found.'
    });
  }

  res.json({
    message: 'Department deleted successfully.'
  });
};

// ==========================================
// CATEGORY MANAGEMENT
// ==========================================

exports.getCategories = async (req, res) => {
  const [rows] = await db.execute(`
    SELECT
      c.id,
      c.name,
      c.description,
      c.department_id,
      d.name AS department_name
    FROM categories c
    JOIN departments d ON d.id = c.department_id
    ORDER BY d.name, c.name
  `);

  res.json(rows);
};

exports.createCategory = async (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const departmentId = Number(req.body.department_id);

  if (!name || !Number.isInteger(departmentId) || departmentId <= 0) {
    return res.status(400).json({
      message: 'Category name and department are required.'
    });
  }

  const [departments] = await db.execute(
    'SELECT id FROM departments WHERE id = ?',
    [departmentId]
  );

  if (!departments.length) {
    return res.status(404).json({
      message: 'Department not found.'
    });
  }

  try {
    const [result] = await db.execute(
      `INSERT INTO categories
       (name, description, department_id)
       VALUES (?, ?, ?)`,
      [name, description || null, departmentId]
    );

    res.status(201).json({
      message: 'Category added successfully.',
      id: result.insertId
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'Category already exists.'
      });
    }
    throw err;
  }
};

exports.updateCategory = async (req, res) => {
  const id = Number(req.params.id);
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  const departmentId = Number(req.body.department_id);

  if (
    !Number.isInteger(id) || id <= 0 ||
    !name ||
    !Number.isInteger(departmentId) || departmentId <= 0
  ) {
    return res.status(400).json({
      message: 'Valid category, name and department are required.'
    });
  }

  const [departments] = await db.execute(
    'SELECT id FROM departments WHERE id = ?',
    [departmentId]
  );

  if (!departments.length) {
    return res.status(404).json({
      message: 'Department not found.'
    });
  }

  try {
    const [result] = await db.execute(
      `UPDATE categories
       SET name = ?, description = ?, department_id = ?
       WHERE id = ?`,
      [name, description || null, departmentId, id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        message: 'Category not found.'
      });
    }

    res.json({
      message: 'Category updated successfully.'
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'Category name already exists.'
      });
    }
    throw err;
  }
};

exports.deleteCategory = async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      message: 'Invalid category ID.'
    });
  }

  const [result] = await db.execute(
    'DELETE FROM categories WHERE id = ?',
    [id]
  );

  if (!result.affectedRows) {
    return res.status(404).json({
      message: 'Category not found.'
    });
  }

  res.json({
    message: 'Category deleted successfully.'
  });
};

// ==========================================
// DEPARTMENT-WISE ANALYTICS
// ==========================================

exports.departmentStats = async (req, res) => {
  const [rows] = await db.execute(`
    SELECT
      COALESCE(d.name, 'General Administration') AS department,
      c.category,
      COUNT(*) AS total
    FROM complaints c
    LEFT JOIN categories cat ON cat.name = c.category
    LEFT JOIN departments d ON d.id = cat.department_id
    GROUP BY d.name, c.category
    ORDER BY department, total DESC
  `);

  res.json(rows);
};
// ==========================================
// CREATE NEW ADMIN
// ==========================================

exports.createAdmin = async (req, res) => {
  try {
    const { full_name, email, phone, password } = req.body || {};

    if (
      !full_name?.trim() ||
      !email?.trim() ||
      !phone?.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: 'All fields are required.'
      });
    }

    if (!/^\d{10}$/.test(String(phone))) {
      return res.status(400).json({
        message: 'Enter a valid 10-digit phone number.'
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: 'Password must contain at least 8 characters.'
      });
    }

    const bcrypt = require('bcrypt');
    const hash = await bcrypt.hash(password, 10);

    await db.execute(
      `INSERT INTO users
       (full_name, email, phone, role, password)
       VALUES (?, ?, ?, 'admin', ?)`,
      [
        full_name.trim(),
        email.trim().toLowerCase(),
        String(phone),
        hash
      ]
    );

    return res.status(201).json({
      message: 'New admin created successfully.'
    });

  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'Email is already registered.'
      });
    }

    console.error('Create admin error:', err);

    return res.status(500).json({
      message: 'Could not create admin.'
    });
  }
};

// ==========================================
// RESOLUTION PROOF VERIFICATION
// ==========================================

// Admin approves worker's resolution proof
exports.verifyResolution = async (req, res) => {
  const complaintId = Number(req.params.complaintId);

  if (!Number.isInteger(complaintId) || complaintId <= 0) {
    return res.status(400).json({
      message: 'Invalid complaint ID.'
    });
  }

  const [complaints] = await db.execute(
    `SELECT id, user_id, assigned_worker_id, resolution_image
     FROM complaints
     WHERE id = ? AND status = 'Pending Verification'`,
    [complaintId]
  );

  if (!complaints.length || !complaints[0].resolution_image) {
    return res.status(404).json({
      message: 'Pending resolution proof not found.'
    });
  }

  const complaint = complaints[0];

  await db.execute(
    `UPDATE complaints
     SET status = 'Resolved',
         verified_by = ?,
         verified_at = NOW()
     WHERE id = ? AND status = 'Pending Verification'`,
    [req.user.id, complaintId]
  );

  await db.execute(
    `INSERT INTO notifications
     (user_id, complaint_id, title, message, notification_type)
     VALUES (?, ?, ?, ?, ?)`,
    [
      complaint.user_id,
      complaintId,
      'Complaint Resolved',
      `Your complaint #${complaintId} has been verified and resolved.`,
      'Resolution'
    ]
  );

  res.json({
    message: 'Resolution proof approved. Complaint marked as Resolved.'
  });
};

// Admin rejects worker's resolution proof
exports.rejectResolution = async (req, res) => {
  const complaintId = Number(req.params.complaintId);
  const reason = String(req.body.reason || '').trim();

  if (!Number.isInteger(complaintId) || complaintId <= 0) {
    return res.status(400).json({
      message: 'Invalid complaint ID.'
    });
  }

  if (!reason) {
    return res.status(400).json({
      message: 'Please provide a rejection reason.'
    });
  }

  const [complaints] = await db.execute(
    `SELECT id, assigned_worker_id, resolution_image
     FROM complaints
     WHERE id = ? AND status = 'Pending Verification'`,
    [complaintId]
  );

  if (!complaints.length) {
    return res.status(404).json({
      message: 'Pending resolution proof not found.'
    });
  }

  const complaint = complaints[0];

  await db.execute(
    `UPDATE complaints
     SET status = 'In Progress',
         resolution_image = NULL,
         verified_by = NULL,
         verified_at = NULL
     WHERE id = ? AND status = 'Pending Verification'`,
    [complaintId]
  );

  await db.execute(
    `INSERT INTO notifications
     (user_id, complaint_id, title, message, notification_type)
     VALUES (?, ?, ?, ?, ?)`,
    [
      complaint.assigned_worker_id,
      complaintId,
      'Resolution Proof Rejected',
      `Your proof for complaint #${complaintId} was rejected. Reason: ${reason}. Please upload a new proof photo.`,
      'Verification'
    ]
  );

  if (complaint.resolution_image) {
    const fs = require('fs');
    const path = require('path');
    const imagePath = path.join(
      __dirname,
      '..',
      'uploads',
      path.basename(complaint.resolution_image)
    );

    fs.unlink(imagePath, () => {});
  }

  res.json({
    message: 'Proof rejected. Worker has been notified.'
  });
};
