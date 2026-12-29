
const path = require('path');
const fs = require('fs/promises');
const db = require('../config/db');
const duplicates = require('../services/duplicateService');

const CATEGORIES = [
  'Water Leakage',
  'Water Pollution',
  'Water Shortage',
  'Pipeline Damage',
  'Water Wastage',
  'Drainage Issues',
  'Other'
];


exports.listCategories = async (req, res) => {
  const [rows] = await db.execute('SELECT name FROM categories ORDER BY name');
  res.json(rows.length ? rows.map(row => row.name) : CATEGORIES);
};

exports.create = async (req, res) => {
  const b = req.body || {};
  const latitude = parseFloat(b.latitude);
  const longitude = parseFloat(b.longitude);

  if (
    !b.title?.trim() ||
    !b.description?.trim() ||
    !b.address?.trim() ||
    !String(b.category || '').trim() ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    if (req.file) await fs.unlink(req.file.path);

    return res.status(400).json({
      message: 'Fill every field and pick a location on the map.'
    });
  }

  const [configuredCategories] = await db.execute('SELECT id FROM categories WHERE name = ? LIMIT 1', [b.category]);
  if (!CATEGORIES.includes(b.category) && !configuredCategories.length) {
    if (req.file) await fs.unlink(req.file.path);
    return res.status(400).json({ message: 'Please select a valid complaint category.' });
  }

  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    const complaint = {
      category: b.category,
      description: b.description.trim(),
      latitude,
      longitude,
      user_id: req.user.id
    };

    // Check whether this issue already exists nearby.
    const match = await duplicates.findMatch(conn, complaint);

    let complaintId;
    let merged = false;

    if (match?.type === 'merge_other_user') {
      // Same nearby issue reported by another citizen: attach it to the main complaint.
      complaintId = match.id;
      merged = true;

      await conn.execute(
        `INSERT INTO complaint_reports
          (complaint_id, user_id, title, description, image,
           address, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          complaintId,
          req.user.id,
          b.title.trim(),
          b.description.trim(),
          req.file?.filename ?? null,
          b.address.trim(),
          latitude,
          longitude
        ]
      );

      // Preserve this reporter's location record.
      await conn.execute(
        `INSERT INTO locations
          (user_id, complaint_id, address, latitude, longitude)
         VALUES (?, ?, ?, ?, ?)`,
        [
          req.user.id,
          complaintId,
          b.address.trim(),
          latitude,
          longitude
        ]
      );

    } else {
      // No matching complaint: create a new main complaint.
      const [result] = await conn.execute(
        `INSERT INTO complaints
          (user_id, title, description, category, image,
           address, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          b.title.trim(),
          b.description.trim(),
          b.category,
          req.file?.filename ?? null,
          b.address.trim(),
          latitude,
          longitude
        ]
      );

      complaintId = result.insertId;
      if (match?.type === 'same_user_different_location') {
        await duplicates.saveMatch(conn, complaintId, match);
      }

      // Save the first reporter's details too.
      await conn.execute(
        `INSERT INTO complaint_reports
          (complaint_id, user_id, title, description, image,
           address, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          complaintId,
          req.user.id,
          b.title.trim(),
          b.description.trim(),
          req.file?.filename ?? null,
          b.address.trim(),
          latitude,
          longitude
        ]
      );

      await conn.execute(
        `INSERT INTO locations
          (user_id, complaint_id, address, latitude, longitude)
         VALUES (?, ?, ?, ?, ?)`,
        [req.user.id, complaintId, b.address.trim(), latitude, longitude]
      );
      await conn.execute(
        `INSERT INTO complaint_status_history (complaint_id, previous_status, new_status, changed_by, remarks)
         VALUES (?, NULL, 'Pending', ?, 'Complaint registered by citizen.')`,
        [complaintId, req.user.id]
      );
    }

    await conn.commit();

    return res.status(merged ? 200 : 201).json({
      message: merged
        ? 'Your report has been added to an existing nearby complaint.'
        : match?.type === 'same_user_different_location'
          ? 'Complaint submitted. A possible repeat issue at a different location was flagged for review.'
          : 'Complaint submitted successfully.',
      id: complaintId,
      merged,
      possibleDuplicate: match?.type === 'same_user_different_location'
    });

  } catch (err) {
    await conn.rollback();

    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (fileError) {
        if (fileError.code !== 'ENOENT') {
          console.error('Uploaded image cleanup failed:', fileError);
        }
      }
    }

    throw err;

  } finally {
    conn.release();
  }
};


// Show complaints reported by this user,
// including complaints merged into another user's complaint.
exports.mine = async (req, res) => {
  try {
  const [rows] = await db.execute(
    `SELECT DISTINCT c.id, c.user_id, c.title, c.description, c.category, c.image,
       c.address, c.latitude, c.longitude, c.status, c.created_at, c.updated_at,
       c.assigned_worker_id, c.assigned_at, c.priority, c.deadline_days, c.deadline_at,
       c.verified_by, c.verified_at, worker.full_name AS assigned_worker_name,
       CASE WHEN c.status = 'Resolved' THEN c.resolution_image ELSE NULL END AS user_resolution_image,
       CASE WHEN c.status = 'Resolved' THEN c.completion_remarks ELSE NULL END AS user_completion_remarks
     FROM complaints c
     LEFT JOIN complaint_reports cr
       ON cr.complaint_id = c.id
     LEFT JOIN users worker ON worker.id = c.assigned_worker_id
     WHERE c.user_id = ? OR cr.user_id = ?
     ORDER BY c.id DESC`,
    [req.user.id, req.user.id]
  );

  res.json(rows);
  } catch (err) {
    console.error('User dashboard complaints query failed:', err.code, err.sqlMessage || err.message);
    throw err;
  }
};


exports.timeline = async (req, res) => {
  const complaintId = Number(req.params.id);
  if (!Number.isInteger(complaintId) || complaintId <= 0) return res.status(400).json({ message: 'Invalid complaint ID.' });
  const [owned] = await db.execute(`SELECT c.id FROM complaints c LEFT JOIN complaint_reports cr ON cr.complaint_id = c.id WHERE c.id = ? AND (c.user_id = ? OR cr.user_id = ?) LIMIT 1`, [complaintId, req.user.id, req.user.id]);
  if (!owned.length) return res.status(404).json({ message: 'Complaint not found.' });
  const [rows] = await db.execute(`SELECT h.previous_status, h.new_status, h.remarks, h.created_at, u.full_name AS changed_by_name, u.role AS changed_by_role FROM complaint_status_history h LEFT JOIN users u ON u.id = h.changed_by WHERE h.complaint_id = ? ORDER BY h.created_at ASC, h.id ASC`, [complaintId]);
  res.json(rows);
};

exports.deleteImage = async (req, res) => {
  
exports.deleteImage = async (req, res) => {
  const complaintId = Number(req.params.id);

  if (!Number.isInteger(complaintId) || complaintId <= 0) {
    return res.status(400).json({
      message: 'Invalid complaint ID.'
    });
  }

  const [rows] = await db.execute(
    'SELECT image FROM complaints WHERE id = ? AND user_id = ?',
    [complaintId, req.user.id]
  );

  if (!rows.length) {
    return res.status(404).json({
      message: 'Complaint not found or access denied.'
    });
  }

  if (!rows[0].image) {
    return res.status(400).json({
      message: 'No image attached to this complaint.'
    });
  }

  const imagePath = path.join(
    __dirname,
    '..',
    'uploads',
    path.basename(rows[0].image)
  );

  await db.execute(
    'UPDATE complaints SET image = NULL WHERE id = ? AND user_id = ?',
    [complaintId, req.user.id]
  );

  try {
    await fs.unlink(imagePath);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  res.json({
    message: 'Complaint image deleted successfully.'
  });
};

exports.workerLocation = async (req, res) => {
  const complaintId = Number(req.params.id);

  if (!Number.isInteger(complaintId) || complaintId <= 0) {
    return res.status(400).json({
      message: 'Invalid complaint ID.'
    });
  }

  const [owned] = await db.execute(
    `SELECT c.id
     FROM complaints c
     LEFT JOIN complaint_reports cr ON cr.complaint_id = c.id
     WHERE c.id = ?
       AND (c.user_id = ? OR cr.user_id = ?)
     LIMIT 1`,
    [complaintId, req.user.id, req.user.id]
  );

  if (!owned.length) {
    return res.status(404).json({
      message: 'Complaint not found.'
    });
  }

  const [rows] = await db.execute(
    `SELECT latitude, longitude, is_sharing, updated_at
     FROM worker_locations
     WHERE complaint_id = ?
     LIMIT 1`,
    [complaintId]
  );

  if (!rows.length) {
    return res.json({
      is_sharing: false,
      latitude: null,
      longitude: null,
      updated_at: null
    });
  }

  res.json({
    is_sharing: Boolean(rows[0].is_sharing),
    latitude: rows[0].latitude,
    longitude: rows[0].longitude,
    updated_at: rows[0].updated_at
  });
};
}

exports.workerLocation = async (req, res) => {
  const complaintId = Number(req.params.id);

  if (!Number.isInteger(complaintId) || complaintId <= 0) {
    return res.status(400).json({
      message: 'Invalid complaint ID.'
    });
  }

  const [owned] = await db.execute(
    `SELECT c.id
     FROM complaints c
     LEFT JOIN complaint_reports cr ON cr.complaint_id = c.id
     WHERE c.id = ?
       AND (c.user_id = ? OR cr.user_id = ?)
     LIMIT 1`,
    [complaintId, req.user.id, req.user.id]
  );

  if (!owned.length) {
    return res.status(404).json({
      message: 'Complaint not found.'
    });
  }

  const [rows] = await db.execute(
    `SELECT latitude, longitude, is_sharing, updated_at
     FROM worker_locations
     WHERE complaint_id = ?
     LIMIT 1`,
    [complaintId]
  );

  if (!rows.length) {
    return res.json({
      is_sharing: false,
      latitude: null,
      longitude: null,
      updated_at: null
    });
  }

  res.json({
    is_sharing: Boolean(rows[0].is_sharing),
    latitude: rows[0].latitude,
    longitude: rows[0].longitude,
    updated_at: rows[0].updated_at
  });
};

