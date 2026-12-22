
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

exports.create = async (req, res) => {
  const b = req.body || {};
  const latitude = parseFloat(b.latitude);
  const longitude = parseFloat(b.longitude);

  if (
    !b.title?.trim() ||
    !b.description?.trim() ||
    !b.address?.trim() ||
    !CATEGORIES.includes(b.category) ||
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

  const conn = await db.getConnection();

  try {
    await conn.beginTransaction();

    const complaint = {
      category: b.category,
      description: b.description.trim(),
      latitude,
      longitude
    };

    // Check whether this issue already exists nearby.
    const match = await duplicates.findMatch(conn, complaint);

    let complaintId;
    let merged = false;

    if (match) {
      // Attach this user's report to the existing main complaint.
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
        [
          req.user.id,
          complaintId,
          b.address.trim(),
          latitude,
          longitude
        ]
      );
    }

    await conn.commit();

    return res.status(merged ? 200 : 201).json({
      message: merged
        ? 'Your report has been added to an existing complaint.'
        : 'Complaint submitted successfully.',
      id: complaintId,
      merged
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
  const [rows] = await db.execute(
    `SELECT DISTINCT c.*
     FROM complaints c
     LEFT JOIN complaint_reports cr
       ON cr.complaint_id = c.id
     WHERE c.user_id = ? OR cr.user_id = ?
     ORDER BY c.id DESC`,
    [req.user.id, req.user.id]
  );

  res.json(rows);
};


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
