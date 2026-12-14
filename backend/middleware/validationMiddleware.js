exports.register = (req, res, next) => {
  const b = req.body || {};
  const fail = m => res.status(400).json({ message: m });
  if (!b.full_name?.trim()) return fail('Enter your full name.');
  if (!/^\S+@\S+\.\S+$/.test(b.email || '')) return fail('Enter a valid email.');
  if (!/^\d{10}$/.test(b.phone || '')) return fail('Phone number must be 10 digits.');
  if ((b.password || '').length < 8) return fail('Password needs at least 8 characters.');
  if (b.password !== b.confirm_password) return fail('Passwords do not match.');
  if (typeof b.latitude !== 'number' || typeof b.longitude !== 'number') return fail('Click the map to set your location.');
  next();
};
