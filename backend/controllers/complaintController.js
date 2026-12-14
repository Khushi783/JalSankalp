const fs = require('fs/promises');
const db = require('../config/db');
const duplicates = require('../services/duplicateService');
const CATEGORIES = ['Water Leakage','Water Pollution','Water Shortage','Pipeline Damage','Water Wastage','Drainage Issues','Other'];
exports.create = async (req, res) => {
  const b = req.body || {}, latitude = parseFloat(b.latitude), longitude = parseFloat(b.longitude);
  if (!b.title?.trim() || !b.description?.trim() || !b.address?.trim() || !CATEGORIES.includes(b.category)
      || !(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) {
    if (req.file) await fs.unlink(req.file.path);
    return res.status(400).json({ message: 'Fill every field and pick a location on the map.' });
  }
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.execute('INSERT INTO complaints (user_id,title,description,category,image,address,latitude,longitude) VALUES (?,?,?,?,?,?,?,?)',
      [req.user.id, b.title.trim(), b.description.trim(), b.category, req.file?.filename ?? null, b.address.trim(), latitude, longitude]);
    await conn.execute('INSERT INTO locations (user_id,complaint_id,address,latitude,longitude) VALUES (?,?,?,?,?)',
      [req.user.id, r.insertId, b.address.trim(), latitude, longitude]);
    const found = await duplicates.saveMatches(conn, { id: r.insertId, category: b.category, description: b.description, latitude, longitude });
    await conn.commit();
    res.status(201).json({ id: r.insertId, duplicates: found });
  } catch (err) {
    await conn.rollback();
    if (req.file) await fs.unlink(req.file.path);
    throw err;
  } finally { conn.release(); }
};
exports.mine = async (req, res) => {
  const [rows] = await db.execute('SELECT * FROM complaints WHERE user_id=? ORDER BY id DESC', [req.user.id]);
  res.json(rows);
};
