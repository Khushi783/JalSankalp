const db = require('../config/db');
exports.list = async (req, res) => {
  const [rows] = await db.execute(`SELECT notification_id, complaint_id, title, message, notification_type, is_read, created_at
    FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`, [req.user.id]);
  res.json(rows);
};
exports.markRead = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Invalid notification ID.' });
  const [result] = await db.execute('UPDATE notifications SET is_read = TRUE WHERE notification_id = ? AND user_id = ?', [id, req.user.id]);
  if (!result.affectedRows) return res.status(404).json({ message: 'Notification not found.' });
  res.json({ message: 'Notification marked as read.' });
};
exports.markAllRead = async (req, res) => {
  await db.execute('UPDATE notifications SET is_read = TRUE WHERE user_id = ?', [req.user.id]);
  res.json({ message: 'All notifications marked as read.' });
};
