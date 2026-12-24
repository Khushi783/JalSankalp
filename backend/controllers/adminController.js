
const db = require('../config/db');

// ==========================================
// COMPLAINT MANAGEMENT
// ==========================================

exports.allComplaints = async (req, res) => {
  const [rows] = await db.execute(`
    SELECT c.*, u.full_name AS citizen_name, u.phone AS citizen_phone,
      w.full_name AS worker_name, w.phone AS worker_phone,
      d.name AS department_name, a.severity, a.suggested_action,
      wl.latitude AS worker_latitude, wl.longitude AS worker_longitude,
      wl.updated_at AS worker_location_updated_at, wl.is_sharing AS worker_is_sharing
    FROM complaints c
    JOIN users u ON u.id = c.user_id
    LEFT JOIN users w ON w.id = c.assigned_worker_id
    LEFT JOIN (SELECT name, MIN(department_id) AS department_id FROM categories GROUP BY name) cat ON cat.name = c.category
    LEFT JOIN departments d ON d.id = cat.department_id
    LEFT JOIN worker_locations wl ON wl.complaint_id = c.id AND wl.is_sharing = TRUE
    LEFT JOIN (
      SELECT complaint_id, MAX(id) AS latest_id
      FROM ai_analysis
      GROUP BY complaint_id
    ) latest_a ON latest_a.complaint_id = c.id
    LEFT JOIN ai_analysis a ON a.id = latest_a.latest_id
    ORDER BY CASE c.priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 WHEN 'Low' THEN 3 ELSE 4 END, c.deadline_at ASC, c.id DESC
  `);
  res.json(rows);
};

// ==========================================
// WORKER MANAGEMENT
// ==========================================

exports.getWorkers = async (req, res) => {
  try {
    const [workers] = await db.execute(`
      SELECT
        u.id,
        u.full_name,
        u.email,
        u.phone,
        GROUP_CONCAT(DISTINCT d.name ORDER BY d.name SEPARATOR ', ') AS departments,
        GROUP_CONCAT(DISTINCT d.id ORDER BY d.id SEPARATOR ',') AS department_ids
      FROM users u
      LEFT JOIN worker_departments wd ON wd.worker_id = u.id
      LEFT JOIN departments d ON d.id = wd.department_id
      WHERE u.role = 'worker'
      GROUP BY u.id, u.full_name, u.email, u.phone
      ORDER BY u.full_name
    `);
    res.json(workers);
  } catch (err) {
    console.error('Admin getWorkers failed:', err.code, err.message);
    if (['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(err.code)) {
      return res.status(503).json({
        message: 'Worker management database setup is incomplete. In MySQL Workbench, select jalsankalp_db and run database/upgrade_existing_mysql.sql, then restart the backend.'
      });
    }
    throw err;
  }
};

exports.createWorker = async (req, res) => {
  const { full_name, email, phone, password } = req.body || {};
  const departmentIds = Array.isArray(req.body?.department_ids)
    ? [...new Set(req.body.department_ids.map(Number).filter(n => Number.isInteger(n) && n > 0))]
    : [];
  const normalizedEmail = String(email || '').trim().toLowerCase();

  if (
    !String(full_name || '').trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    !/^\d{10}$/.test(String(phone || '')) ||
    typeof password !== 'string' ||
    password.length < 8 ||
    !departmentIds.length
  ) {
    return res.status(400).json({
      message: 'Enter a name, valid email, 10-digit phone, password of at least 8 characters and select at least one department.'
    });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [validDepartments] = await conn.execute(
      `SELECT id FROM departments WHERE id IN (${departmentIds.map(() => '?').join(',')})`,
      departmentIds
    );
    if (validDepartments.length !== departmentIds.length) {
      await conn.rollback();
      return res.status(400).json({ message: 'One or more selected departments do not exist. Refresh the department list and try again.' });
    }

    const [existing] = await conn.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [normalizedEmail]);
    if (existing.length) {
      await conn.rollback();
      return res.status(409).json({ message: 'This email is already registered. Use a different email address.' });
    }

    const bcrypt = require('bcrypt');
    const hash = await bcrypt.hash(password, 12);
    const [result] = await conn.execute(
      `INSERT INTO users (full_name, email, phone, role, password)
       VALUES (?, ?, ?, 'worker', ?)`,
      [String(full_name).trim(), normalizedEmail, String(phone), hash]
    );

    for (const departmentId of departmentIds) {
      await conn.execute(
        'INSERT INTO worker_departments (worker_id, department_id) VALUES (?, ?)',
        [result.insertId, departmentId]
      );
    }

    await conn.commit();
    return res.status(201).json({
      message: 'Worker account created successfully.',
      id: result.insertId,
      worker: {
        id: result.insertId,
        full_name: String(full_name).trim(),
        email: normalizedEmail,
        phone: String(phone),
        department_ids: departmentIds.join(',')
      }
    });
  } catch (err) {
    try { await conn.rollback(); } catch {}
    console.error('Admin createWorker failed:', err.code, err.message);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'This email is already registered. Use a different email address.' });
    }
    if (['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR', 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD'].includes(err.code)) {
      return res.status(503).json({
        message: 'The database is missing worker-management setup. Run database/upgrade_existing_mysql.sql in MySQL Workbench, make sure the selected database is jalsankalp_db, and restart the backend.'
      });
    }
    return res.status(500).json({ message: 'Worker account could not be created. Check the backend terminal for the database error.' });
  } finally {
    conn.release();
  }
};
exports.updateWorkerDepartments = async (req, res) => {
  const workerId = Number(req.params.workerId);
  const ids = Array.isArray(req.body?.department_ids)
    ? [...new Set(req.body.department_ids.map(Number))]
    : [];
  if (!Number.isInteger(workerId) || workerId <= 0 || !ids.length || ids.some(id => !Number.isInteger(id) || id <= 0)) {
    return res.status(400).json({ message: 'Select a valid worker and at least one valid department.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [workers] = await conn.execute(
      "SELECT id FROM users WHERE id = ? AND role = 'worker' FOR UPDATE",
      [workerId]
    );
    if (!workers.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'Worker not found.' });
    }

    const [departments] = await conn.execute(
      `SELECT id FROM departments WHERE id IN (${ids.map(() => '?').join(',')})`,
      ids
    );
    if (departments.length !== ids.length) {
      await conn.rollback();
      return res.status(400).json({ message: 'One or more selected departments do not exist. Refresh and try again.' });
    }

    await conn.execute('DELETE FROM worker_departments WHERE worker_id = ?', [workerId]);
    for (const id of ids) {
      await conn.execute(
        'INSERT INTO worker_departments (worker_id, department_id) VALUES (?, ?)',
        [workerId, id]
      );
    }
    await conn.commit();
    return res.json({ message: 'Worker departments updated successfully.' });
  } catch (err) {
    try { await conn.rollback(); } catch {}
    console.error('Admin updateWorkerDepartments failed:', err.code, err.message);
    if (['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(err.code)) {
      return res.status(503).json({
        message: 'Worker department tables are missing. Run database/upgrade_existing_mysql.sql in MySQL Workbench.'
      });
    }
    return res.status(500).json({ message: 'Could not update worker departments. Check the backend terminal.' });
  } finally {
    conn.release();
  }
};
exports.assignWorker = async (req, res) => {
  const complaintId = Number(req.params.complaintId);
  const workerId = Number(req.body?.workerId);
  const priority = ['High', 'Medium', 'Low'].includes(req.body?.priority) ? req.body.priority : 'Medium';
  const deadlineDays = Number(req.body?.deadlineDays);

  if (
    !Number.isInteger(complaintId) || complaintId <= 0 ||
    !Number.isInteger(workerId) || workerId <= 0 ||
    ![15, 21].includes(deadlineDays)
  ) {
    return res.status(400).json({
      message: 'Select a valid worker, priority and deadline of 15 or 21 days.'
    });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [workers] = await conn.execute(
      `SELECT id, full_name FROM users
       WHERE id = ? AND role = 'worker'
       FOR UPDATE`,
      [workerId]
    );
    if (!workers.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'Worker not found. Refresh the worker list and try again.' });
    }
    const [workerDepartments] = await conn.execute(
      'SELECT department_id FROM worker_departments WHERE worker_id = ?',
      [workerId]
    );

    const [complaints] = await conn.execute(
      `SELECT id, user_id, title, category, status
       FROM complaints WHERE id = ? FOR UPDATE`,
      [complaintId]
    );
    if (!complaints.length) {
      await conn.rollback();
      return res.status(404).json({ message: 'Complaint not found.' });
    }

    const complaint = complaints[0];
    if (!['Pending', 'Assigned', 'In Progress'].includes(complaint.status)) {
      await conn.rollback();
      return res.status(409).json({ message: `Complaint #${complaintId} cannot be assigned while its status is "${complaint.status}".` });
    }

    // A complaint stores its category name. Resolve all department mappings for
    // that name so duplicate category names do not arbitrarily select one department.
    const [categoryRows] = await conn.execute(
      'SELECT DISTINCT department_id FROM categories WHERE name = ?',
      [complaint.category]
    );
    if (categoryRows.length) {
      const allowedDepartmentIds = new Set(categoryRows.map(row => Number(row.department_id)));
      const workerDepartmentIds = workerDepartments.map(row => Number(row.department_id));
      if (!workerDepartmentIds.some(id => allowedDepartmentIds.has(id))) {
        await conn.rollback();
        return res.status(400).json({
          message: ` ${workers[0].full_name} is not assigned to the department for "${complaint.category}". Open Workers, assign the correct department to this worker, then retry.`
        });
      }
    }

    const [previousRows] = await conn.execute(
      'SELECT status FROM complaints WHERE id = ?',
      [complaintId]
    );
    const previousStatus = previousRows[0]?.status || complaint.status;

    await conn.execute(
      `UPDATE complaints
       SET assigned_worker_id = ?, assigned_at = NOW(), status = 'Assigned',
           priority = ?, deadline_days = ?,
           deadline_at = DATE_ADD(NOW(), INTERVAL ${deadlineDays} DAY)
       WHERE id = ?`,
      [workerId, priority, deadlineDays, complaintId]
    );

    // Reassignment starts a new deadline window, so old reminder de-duplication
    // records for this complaint must be cleared within the same transaction.
    await conn.execute('DELETE FROM reminder_events WHERE complaint_id = ?', [complaintId]);

    await conn.execute(
      `INSERT INTO complaint_status_history
       (complaint_id, previous_status, new_status, changed_by, remarks)
       VALUES (?, ?, 'Assigned', ?, ?)`,
      [complaintId, previousStatus, req.user.id, `Assigned to worker #${workerId}; ${priority} priority; ${deadlineDays}-day deadline.`]
    );

    await conn.execute(
      `INSERT INTO notifications
       (user_id, complaint_id, title, message, notification_type)
       VALUES (?, ?, 'New task assigned', ?, 'assignment')`,
      [workerId, complaintId, `Complaint #${complaintId} (${complaint.title}) has been assigned to you. Priority: ${priority}. Deadline: ${deadlineDays} days.`]
    );

    await conn.execute(
      `INSERT INTO notifications
       (user_id, complaint_id, title, message, notification_type)
       VALUES (?, ?, 'Complaint assigned', ?, 'Status')`,
      [complaint.user_id, complaintId, `A worker has been assigned to your complaint #${complaintId}. Current status: Assigned.`]
    );

    await conn.commit();
    return res.json({ message: 'Worker assigned successfully with priority and deadline.' });
  } catch (err) {
    try { await conn.rollback(); } catch {}
    console.error('Admin assignWorker failed:', err.code, err.message);
    if (['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(err.code)) {
      return res.status(503).json({
        message: 'The complaint-assignment database setup is incomplete. Run database/upgrade_existing_mysql.sql in MySQL Workbench and restart the backend.'
      });
    }
    return res.status(500).json({
      message: `Worker assignment failed${err.code ? ` (MySQL ${err.code})` : ''}. ${err.sqlMessage || err.message || 'Check the backend terminal for details.'}`
    });
  } finally {
    conn.release();
  }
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
    LEFT JOIN (SELECT name, MIN(department_id) AS department_id FROM categories GROUP BY name) cat ON cat.name = c.category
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
    `SELECT id, user_id, assigned_worker_id, resolution_image, completion_remarks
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

  const [verified] = await db.execute(
    `UPDATE complaints
     SET status = 'Resolved', verified_by = ?, verified_at = NOW()
     WHERE id = ? AND status = 'Pending Verification'`,
    [req.user.id, complaintId]
  );
  if (!verified.affectedRows) return res.status(409).json({ message: 'This complaint has already been reviewed. Refresh the dashboard.' });

  await db.execute(`INSERT INTO complaint_status_history (complaint_id, previous_status, new_status, changed_by, remarks) VALUES (?, 'Pending Verification', 'Resolved', ?, ?)`, [complaintId, req.user.id, 'Resolution proof approved by officer.']);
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

  if (complaint.assigned_worker_id) {
    await db.execute(
      `INSERT INTO notifications (user_id, complaint_id, title, message, notification_type)
       VALUES (?, ?, 'Resolution approved', ?, 'Verification')`,
      [complaint.assigned_worker_id, complaintId, `Your resolution proof for complaint #${complaintId} was approved.`]
    );
  }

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

  const [rejected] = await db.execute(
    `UPDATE complaints
     SET status = 'In Progress', resolution_image = NULL,
         verified_by = NULL, verified_at = NULL, rejection_remarks = ?
     WHERE id = ? AND status = 'Pending Verification'`,
    [reason, complaintId]
  );
  if (!rejected.affectedRows) return res.status(409).json({ message: 'This complaint has already been reviewed. Refresh the dashboard.' });
  await db.execute(`INSERT INTO complaint_status_history (complaint_id, previous_status, new_status, changed_by, remarks) VALUES (?, 'Pending Verification', 'In Progress', ?, ?)`, [complaintId, req.user.id, `Proof rejected: ${reason}`]);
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


// ==========================================
// READ-ONLY DATABASE MONITOR (ADMIN ONLY)
// ==========================================
const DATABASE_MONITOR_TABLES = [
  'users', 'complaints', 'departments', 'categories',
  'worker_departments', 'notifications', 'reminder_events',
  'ai_analysis', 'complaint_reports', 'complaint_status_history',
  'duplicate_complaints', 'locations', 'worker_locations'
];

exports.databaseOverview = async (req, res) => {
  try {
    const [tables] = await db.execute(
      `SELECT TABLE_NAME AS table_name, TABLE_ROWS AS approximate_rows
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (${DATABASE_MONITOR_TABLES.map(() => '?').join(',')})
       ORDER BY TABLE_NAME`, DATABASE_MONITOR_TABLES
    );
    const [connection] = await db.execute('SELECT DATABASE() AS database_name, NOW() AS server_time');
    const counts = {};
    for (const table of tables) {
      // Identifiers are selected exclusively from the fixed allowlist above.
      const [rows] = await db.query(`SELECT COUNT(*) AS total FROM \`${table.table_name}\``);
      counts[table.table_name] = Number(rows[0].total);
    }
    return res.json({ connected: true, database: connection[0].database_name, server_time: connection[0].server_time, tables: tables.map(t => ({ name: t.table_name, count: counts[t.table_name] ?? 0 })) });
  } catch (err) {
    console.error('Database monitor overview failed:', err.code, err.message);
    return res.status(503).json({ connected: false, message: 'Database information is unavailable. Check the MySQL connection and database schema.' });
  }
};

exports.databaseTableRows = async (req, res) => {
  const table = String(req.params.table || '');
  if (!DATABASE_MONITOR_TABLES.includes(table)) return res.status(400).json({ message: 'This table is not available in Database Management.' });
  const search = String(req.query.search || '').trim().slice(0, 100);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  try {
    const [columns] = await db.execute(
      `SELECT COLUMN_NAME AS name, DATA_TYPE AS data_type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION`, [table]
    );
    if (!columns.length) return res.status(404).json({ message: 'Table does not exist in the connected database. Run the supplied database migrations if this table is required.' });
    const safeColumns = columns.map(c => c.name).filter(name => !(table === 'users' && ['password', 'password_hash', 'reset_token'].includes(name.toLowerCase())));
    const textColumns = columns.filter(c => /char|text|enum|set/i.test(c.data_type)).map(c => c.name);
    let where = '';
    const params = [];
    if (search && textColumns.length) {
      where = ' WHERE (' + textColumns.map(name => `CAST(\`${name}\` AS CHAR) LIKE ?`).join(' OR ') + ')';
      textColumns.forEach(() => params.push(`%${search}%`));
    }
    const [rows] = await db.query(`SELECT ${safeColumns.map(name => `\`${name}\``).join(', ')} FROM \`${table}\`${where} ORDER BY 1 DESC LIMIT ?`, [...params, limit]);
    const [countRows] = await db.query(`SELECT COUNT(*) AS total FROM \`${table}\`${where}`, params);
    return res.json({ table, columns: safeColumns, rows, total: Number(countRows[0].total), limit });
  } catch (err) {
    console.error('Database monitor table read failed:', table, err.code, err.message);
    return res.status(503).json({ message: 'Could not read this table. Check the database schema and backend terminal.' });
  }
};
