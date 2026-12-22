require('dotenv').config();
const express = require('express'), cors = require('cors'), path = require('path');
const db = require('./config/db');
if (!process.env.JWT_SECRET) { console.error('JWT_SECRET is missing in backend/.env'); process.exit(1); }
const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }), express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/complaints', require('./routes/complaintRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/worker', require('./routes/workerRoutes'));
app.use('/api/ai', require('./routes/aiRoutes'));
app.use((err, req, res, next) => {
  console.error(err);
  const upload = err.name === 'MulterError' || err.status === 400;
  res.status(upload ? 400 : 500).json({ message: upload ? err.message : 'Server error. Check the backend terminal.' });
});
db.query('SELECT 1').then(() => {
  console.log('MySQL Database Connected Successfully!');
  app.listen(process.env.PORT || 5000, () => console.log('API running on port ' + (process.env.PORT || 5000)));
}).catch(err => { console.error('MySQL connection failed:', err.code, err.message, '\nCheck backend/.env, the MySQL service and schema.sql.'); process.exit(1); });
