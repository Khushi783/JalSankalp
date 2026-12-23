
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

const FIELDS = [
  'full_name',
  'email',
  'phone',
  'address',
  'city',
  'district',
  'state',
  'pincode',
  'latitude',
  'longitude'
];

// Register a new citizen account
exports.register = async (req, res) => {
  try {
    const {
      password,
      confirm_password,
      latitude,
      longitude
    } = req.body || {};

    // Validate required fields
    const requiredFields = [
      'full_name',
      'email',
      'phone',
      'address',
      'city',
      'district',
      'state',
      'pincode'
    ];

    for (const field of requiredFields) {
      if (!req.body[field] || !String(req.body[field]).trim()) {
        return res.status(400).json({
          message: `${field.replace('_', ' ')} is required.`
        });
      }
    }

    // Validate password
    if (!password || password.length < 8) {
      return res.status(400).json({
        message: 'Password must contain at least 8 characters.'
      });
    }

    if (password !== confirm_password) {
      return res.status(400).json({
        message: 'Passwords do not match.'
      });
    }

    // Validate phone number
    if (!/^\d{10}$/.test(String(req.body.phone))) {
      return res.status(400).json({
        message: 'Please enter a valid 10-digit phone number.'
      });
    }

    // Validate selected map location
    if (
      latitude === undefined || latitude === null || latitude === '' ||
      longitude === undefined || longitude === null || longitude === ''
    ) {
      return res.status(400).json({
        message: 'Please select your location on the map.'
      });
    }

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (
      !Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lng) || lng < -180 || lng > 180
    ) {
      return res.status(400).json({
        message: 'Invalid location coordinates.'
      });
    }

    const values = FIELDS.map(field => {
      if (field === 'latitude') return lat;
      if (field === 'longitude') return lng;

      const value = String(req.body[field]).trim();
      return field === 'email' ? value.toLowerCase() : value;
    });

    const hash = await bcrypt.hash(password, 10);

    // Public registration always creates a normal user account
    await db.execute(
      `INSERT INTO users
       (${FIELDS.join(',')}, role, password)
       VALUES (${FIELDS.map(() => '?').join(',')}, ?, ?)`,
      [...values, 'user', hash]
    );

    return res.status(201).json({
      message: 'Account registered successfully.'
    });

  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        message: 'This email is already registered.'
      });
    }

    console.error('Registration error:', err);

    return res.status(500).json({
      message: 'Registration failed. Please try again.'
    });
  }
};


// Login
exports.login = async (req, res) => {
  const { email = '', password = '' } = req.body || {};

  const [[user]] = await db.execute(
    'SELECT id, password, role FROM users WHERE email = ?',
    [String(email).trim().toLowerCase()]
  );

  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({
      message: 'Wrong email or password.'
    });
  }

  res.json({
    token: jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    )
  });
};


// Get logged-in user's profile
exports.profile = async (req, res) => {
  const [[user]] = await db.execute(
    `SELECT id, role, ${FIELDS.join(',')}
     FROM users
     WHERE id = ?`,
    [req.user.id]
  );

  res.json(user);
};


// Update profile
exports.updateProfile = async (req, res) => {
  const allowedFields = [
    'full_name',
    'phone',
    'address',
    'city',
    'district',
    'state',
    'pincode'
  ];

  const updates = [];
  const values = [];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      const value = String(req.body[field]).trim();

      if (field === 'full_name' && !value) {
        return res.status(400).json({
          message: 'Full name cannot be empty.'
        });
      }

      updates.push(`${field} = ?`);
      values.push(value || null);
    }
  }

  if (updates.length === 0) {
    return res.status(400).json({
      message: 'Please provide at least one field to update.'
    });
  }

  values.push(req.user.id);

  await db.execute(
    `UPDATE users
     SET ${updates.join(', ')}
     WHERE id = ?`,
    values
  );

  const [[user]] = await db.execute(
    `SELECT id, role, ${FIELDS.join(',')}
     FROM users
     WHERE id = ?`,
    [req.user.id]
  );

  res.json({
    message: 'Profile updated successfully.',
    user
  });
};


// Admin self-registration is protected by a server-side invitation code.
// The code is never bundled into the frontend and must be configured privately.
exports.registerAdmin = async (req, res) => {
  try {
    const { full_name, email, phone, password, confirm_password, admin_registration_code } = req.body || {};
    const expectedCode = process.env.ADMIN_REGISTRATION_CODE;
    if (!expectedCode) return res.status(503).json({ message: 'Admin self-registration is disabled. Ask an existing administrator to create your account.' });
    if (!admin_registration_code || admin_registration_code !== expectedCode) return res.status(403).json({ message: 'Invalid administrator invitation code.' });
    if (!String(full_name || '').trim() || !/^\S+@\S+\.\S+$/.test(String(email || '')) || !/^\d{10}$/.test(String(phone || '')) || !password || password.length < 10 || password !== confirm_password) {
      return res.status(400).json({ message: 'Enter a name, valid email, 10-digit phone, matching passwords (at least 10 characters).' });
    }
    const hash = await bcrypt.hash(password, 12);
    await db.execute(`INSERT INTO users (full_name, email, phone, role, password) VALUES (?, ?, ?, 'admin', ?)`, [String(full_name).trim(), String(email).trim().toLowerCase(), String(phone), hash]);
    return res.status(201).json({ message: 'Administrator account registered. You can now log in.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'This email is already registered.' });
    console.error('Admin registration error:', err);
    return res.status(500).json({ message: 'Admin registration failed.' });
  }
};
