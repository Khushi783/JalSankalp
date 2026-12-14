const bcrypt = require('bcrypt'), jwt = require('jsonwebtoken');
const db = require('../config/db');
const FIELDS = ['full_name','email','phone','address','city','district','state','pincode','latitude','longitude'];
exports.register = async (req, res) => {
  const values = FIELDS.map(f => req.body[f] ?? null);
  const hash = await bcrypt.hash(req.body.password, 10);
  try {
    await db.execute(`INSERT INTO users (${FIELDS.join(',')},password) VALUES (${'?,'.repeat(FIELDS.length)}?)`, [...values, hash]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'This email is already registered.' });
    throw err;
  }
  res.status(201).json({ message: 'Registered' });
};
exports.login = async (req, res) => {
  const { email = '', password = '' } = req.body || {};
  const [[user]] = await db.execute('SELECT id,password,role FROM users WHERE email=?', [email]);
  if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ message: 'Wrong email or password.' });
  res.json({ token: jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' }) });
};
exports.profile = async (req, res) => {
  const [[user]] = await db.execute(`SELECT id,role,${FIELDS.join(',')} FROM users WHERE id=?`, [req.user.id]);
  res.json(user);
};
