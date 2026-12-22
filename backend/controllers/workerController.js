
const db = require('../config/db');
const fs = require('fs');
const path = require('path');

// Get complaints assigned to the logged-in worker
exports.myAssignments = async (req, res) => {
  const [rows] = await db.execute(
    `SELECT c.*, u.full_name AS citizen_name, u.phone AS citizen_phone
     FROM complaints c
     JOIN users u ON u.id = c.user_id
     WHERE c.assigned_worker_id = ?
     ORDER BY
       FIELD(c.priority, 'High', 'Medium', 'Low'),
       c.deadline_at ASC`,
    [req.user.id]
  );

  res.json(rows);
};

// Worker can start work but cannot directly resolve a complaint
exports.updateStatus = async (req, res) => {
  const complaintId = Number(req.params.id);
  const { status } = req.body;

  if (
    !Number.isInteger(complaintId) ||
    complaintId <= 0 ||
    status !== 'In Progress'
  ) {
    return res.status(400).json({
      message: 'Worker can only update status to In Progress. Resolution requires proof photo.'
    });
  }

  const [result] = await db.execute(
    `UPDATE complaints
     SET status = 'In Progress'
     WHERE id = ?
       AND assigned_worker_id = ?
       AND status IN ('Assigned', 'In Progress')`,
    [complaintId, req.user.id]
  );

  if (!result.affectedRows) {
    return res.status(404).json({
      message: 'Complaint not found or not assigned to you.'
    });
  }

  res.json({
    message: 'Complaint marked as In Progress.'
  });
};

// Upload resolution proof photo
exports.uploadResolutionProof = async (req, res) => {
  const complaintId = Number(req.params.id);

  if (!Number.isInteger(complaintId) || complaintId <= 0) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({
      message: 'Invalid complaint ID.'
    });
  }

  if (!req.file) {
    return res.status(400).json({
      message: 'Please upload a resolution proof photo.'
    });
  }

  const [complaints] = await db.execute(
    `SELECT id, status
     FROM complaints
     WHERE id = ? AND assigned_worker_id = ?`,
    [complaintId, req.user.id]
  );

  if (!complaints.length) {
    fs.unlink(req.file.path, () => {});
    return res.status(403).json({
      message: 'This complaint is not assigned to you.'
    });
  }

  if (!['Assigned', 'In Progress'].includes(complaints[0].status)) {
    fs.unlink(req.file.path, () => {});
    return res.status(409).json({
      message: 'Proof photo cannot be uploaded for this complaint status.'
    });
  }

  const imageName = req.file.filename;

  try {
    await db.execute(
      `UPDATE complaints
       SET resolution_image = ?,
           status = 'Pending Verification'
       WHERE id = ? AND assigned_worker_id = ?`,
      [imageName, complaintId, req.user.id]
    );

    await db.execute(
      `INSERT INTO notifications
       (user_id, complaint_id, title, message, notification_type)
       SELECT id, ?, 'Resolution proof uploaded',
              ?, 'Verification'
       FROM users
       WHERE role = 'admin'`,
      [
        complaintId,
        `Worker ${req.user.id} has uploaded resolution proof for complaint #${complaintId}. Please verify it.`
      ]
    );

    return res.json({
      message: 'Proof photo uploaded successfully. Waiting for admin verification.',
      status: 'Pending Verification',
      resolution_image: imageName
    });
  } catch (err) {
    fs.unlink(req.file.path, () => {});
    throw err;
  }
};

// Start or update live worker location
exports.updateLocation = async (req, res) => {
  const complaintId = Number(req.params.id);
  const latitude = Number(req.body.latitude);
  const longitude = Number(req.body.longitude);

  if (
    !Number.isInteger(complaintId) ||
    complaintId <= 0 ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return res.status(400).json({
      message: 'Invalid complaint ID or location.'
    });
  }

  const [complaints] = await db.execute(
    'SELECT id FROM complaints WHERE id = ? AND assigned_worker_id = ?',
    [complaintId, req.user.id]
  );

  if (!complaints.length) {
    return res.status(403).json({
      message: 'This complaint is not assigned to you.'
    });
  }

  await db.execute(
    `INSERT INTO worker_locations
      (complaint_id, worker_id, latitude, longitude, is_sharing)
     VALUES (?, ?, ?, ?, TRUE)
     ON DUPLICATE KEY UPDATE
       worker_id = VALUES(worker_id),
       latitude = VALUES(latitude),
       longitude = VALUES(longitude),
       is_sharing = TRUE`,
    [complaintId, req.user.id, latitude, longitude]
  );

  res.json({
    message: 'Live location updated successfully.'
  });
};

// Stop live worker location sharing
exports.stopLocation = async (req, res) => {
  const complaintId = Number(req.params.id);

  if (!Number.isInteger(complaintId) || complaintId <= 0) {
    return res.status(400).json({
      message: 'Invalid complaint ID.'
    });
  }

  await db.execute(
    `UPDATE worker_locations
     SET is_sharing = FALSE
     WHERE complaint_id = ? AND worker_id = ?`,
    [complaintId, req.user.id]
  );

  res.json({
    message: 'Location sharing stopped successfully.'
  });
};
