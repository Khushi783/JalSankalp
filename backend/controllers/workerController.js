const db = require('../config/db');
const fs = require('fs');
const path = require('path');

exports.myAssignments = async (req, res) => {
  const [rows] = await db.execute(`
    SELECT c.*, u.full_name AS citizen_name, u.phone AS citizen_phone, u.email AS citizen_email, d.name AS department_name
    FROM complaints c JOIN users u ON u.id = c.user_id
    LEFT JOIN (SELECT name, MIN(department_id) AS department_id FROM categories GROUP BY name) cat ON cat.name = c.category
    LEFT JOIN departments d ON d.id = cat.department_id
    WHERE c.assigned_worker_id = ?
    ORDER BY CASE c.priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 WHEN 'Low' THEN 3 ELSE 4 END,
      c.deadline_at ASC, c.id DESC`, [req.user.id]);
  res.json(rows);
};

exports.updateStatus = async (req, res) => {
  const complaintId = Number(req.params.id);
  if (!Number.isInteger(complaintId) || complaintId <= 0 || req.body.status !== 'In Progress') {
    return res.status(400).json({ message: 'Worker can only start work. Resolution requires a proof photo and admin verification.' });
  }
  const [owned] = await db.execute('SELECT user_id FROM complaints WHERE id = ? AND assigned_worker_id = ?', [complaintId, req.user.id]);
  if (!owned.length) return res.status(404).json({ message: 'Complaint not found or not assigned to you.' });
  const [result] = await db.execute(`UPDATE complaints SET status = 'In Progress'
    WHERE id = ? AND assigned_worker_id = ? AND status IN ('Assigned','In Progress')`, [complaintId, req.user.id]);
  if (!result.affectedRows) return res.status(409).json({ message: 'Complaint cannot be started in its current status.' });
  await db.execute(`INSERT INTO complaint_status_history (complaint_id, previous_status, new_status, changed_by, remarks) VALUES (?, 'Assigned', 'In Progress', ?, 'Worker started the assigned task.')`, [complaintId, req.user.id]);
  await db.execute(`INSERT INTO notifications (user_id, complaint_id, title, message, notification_type)
    VALUES (?, ?, 'Work started', ?, 'Status')`, [owned[0].user_id, complaintId, `Work has started on your complaint #${complaintId}.`]);
  res.json({ message: 'Complaint marked as In Progress.' });
};

exports.uploadResolutionProof = async (req, res) => {
  const complaintId = Number(req.params.id);
  const removeUpload = () => req.file && fs.unlink(req.file.path, () => {});
  if (!Number.isInteger(complaintId) || complaintId <= 0) { removeUpload(); return res.status(400).json({ message: 'Invalid complaint ID.' }); }
  if (!req.file) return res.status(400).json({ message: 'Please upload a resolution proof photo.' });
  const remarks = String(req.body?.remarks || '').trim();
  if (!remarks || remarks.length > 1000) { removeUpload(); return res.status(400).json({ message: 'Enter completion remarks (maximum 1000 characters) before submitting proof.' }); }
  const [rows] = await db.execute(`SELECT id, status FROM complaints WHERE id = ? AND assigned_worker_id = ?`, [complaintId, req.user.id]);
  if (!rows.length) { removeUpload(); return res.status(403).json({ message: 'This complaint is not assigned to you.' }); }
  if (!['Assigned','In Progress'].includes(rows[0].status)) { removeUpload(); return res.status(409).json({ message: 'Proof cannot be uploaded for this complaint status.' }); }
  try {
    const [updated] = await db.execute(`UPDATE complaints SET resolution_image = ?, completion_remarks = ?, rejection_remarks = NULL, status = 'Pending Verification' WHERE id = ? AND assigned_worker_id = ? AND status IN ('Assigned','In Progress')`, [req.file.filename, remarks, complaintId, req.user.id]);
    if (!updated.affectedRows) { removeUpload(); return res.status(409).json({ message: 'Complaint status changed. Refresh and try again.' }); }
    await db.execute(`INSERT INTO complaint_status_history (complaint_id, previous_status, new_status, changed_by, remarks) VALUES (?, ?, 'Pending Verification', ?, ?)`, [complaintId, rows[0].status, req.user.id, remarks]);
    await db.execute(`INSERT INTO notifications (user_id, complaint_id, title, message, notification_type)
      SELECT id, ?, 'Resolution proof uploaded', ?, 'Verification' FROM users WHERE role = 'admin'`,
      [complaintId, `Worker #${req.user.id} uploaded resolution proof for complaint #${complaintId}. Please verify it.`]);
    res.json({ message: 'Proof uploaded. Waiting for admin verification.', status: 'Pending Verification', resolution_image: req.file.filename });
  } catch (err) { removeUpload(); throw err; }
};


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

  const [rows] = await db.execute(
    `SELECT c.user_id, wl.is_sharing
     FROM complaints c
     LEFT JOIN worker_locations wl ON wl.complaint_id = c.id
     WHERE c.id = ? AND c.assigned_worker_id = ?`,
    [complaintId, req.user.id]
  );

  if (!rows.length) {
    return res.status(403).json({
      message: 'This complaint is not assigned to you.'
    });
  }

  const wasSharing = Number(rows[0].is_sharing) === 1;

  await db.execute(
    `INSERT INTO worker_locations
      (complaint_id, worker_id, latitude, longitude, is_sharing)
     VALUES (?, ?, ?, ?, TRUE)
     ON DUPLICATE KEY UPDATE
       worker_id = VALUES(worker_id),
       latitude = VALUES(latitude),
       longitude = VALUES(longitude),
       is_sharing = TRUE,
       updated_at = CURRENT_TIMESTAMP`,
    [complaintId, req.user.id, latitude, longitude]
  );

  if (!wasSharing) {
    await db.execute(
      `INSERT INTO notifications
        (user_id, complaint_id, title, message, notification_type)
       VALUES (?, ?, 'Worker location sharing started', ?, 'Location')`,
      [
        rows[0].user_id,
        complaintId,
        `Your assigned worker has started sharing live location for complaint #${complaintId}.`
      ]
    );
  }

  res.json({ message: 'Live location updated.' });
};

exports.stopLocation = async (req, res) => {
  const complaintId = Number(req.params.id);
  if (!Number.isInteger(complaintId) || complaintId <= 0) return res.status(400).json({ message: 'Invalid complaint ID.' });
  await db.execute('UPDATE worker_locations SET is_sharing = FALSE WHERE complaint_id = ? AND worker_id = ?', [complaintId, req.user.id]);
  res.json({ message: 'Location sharing stopped.' });
};
