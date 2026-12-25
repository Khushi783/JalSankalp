const path = require('path');
// Always load the environment file beside this server.js, independent of the terminal's working directory.
const envPath = path.join(__dirname, '.env');
const dotenvResult = require('dotenv').config({ path: envPath });
if (dotenvResult.error && dotenvResult.error.code !== 'ENOENT') {
  console.error('Could not read backend/.env:', dotenvResult.error.message);
}
const express = require('express'), cors = require('cors');
const db = require('./config/db');
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim().length < 24) {
  console.error('JWT_SECRET is missing or shorter than 24 characters.');
  console.error('Expected file:', envPath);
  console.error('Create backend/.env (not .env.txt) and add JWT_SECRET=<private random value of at least 24 characters>.');
  process.exit(1);
}
const app = express();
const allowedOrigins = new Set([
  process.env.CLIENT_URL,
  'https://jal-sankalp-gamma.vercel.app',
  'http://localhost:5173',
  'https://localhost',
  'capacitor://localhost'
].filter(Boolean));
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}), express.json({ limit: '1mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'JalSankalp API' }));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/complaints', require('./routes/complaintRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/worker', require('./routes/workerRoutes'));
app.use('/api/ai', require('./routes/aiRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use((err, req, res, next) => {
  console.error('API request failed:', err.code || err.name, err.sqlMessage || err.message);
  const upload = err.name === 'MulterError' || err.status === 400;
  const databaseError = Boolean(err.code && (String(err.code).startsWith('ER_') || String(err.code).startsWith('WARN_')));
  const message = upload
    ? err.message
    : databaseError
      ? `Database error (${err.code}): ${err.sqlMessage || err.message}. Run database/repair_dashboard_and_assignment.sql in MySQL Workbench, then restart the backend.`
      : 'Server error. Check the backend terminal for the exact API error.';
  res.status(upload ? 400 : databaseError ? 503 : 500).json({ message });
});
async function sendDeadlineReminders() {
  try {
    const [tasks] = await db.execute(`SELECT c.id, c.title, c.assigned_worker_id, c.deadline_at
      FROM complaints c WHERE c.assigned_worker_id IS NOT NULL AND c.deadline_at IS NOT NULL
      AND c.status NOT IN ('Resolved','Rejected')`);
    const [admins] = await db.execute("SELECT id FROM users WHERE role = 'admin'");
    const now = Date.now();
    for (const task of tasks) {
      const hoursLeft = (new Date(task.deadline_at).getTime() - now) / 3600000;
      let reminderCode = null;
      let title = '';
      let message = '';
      if (hoursLeft <= 0) {
        reminderCode = 'overdue'; title = 'Task overdue';
        message = `Complaint #${task.id} (${task.title}) is overdue. Please take immediate action.`;
      } else if (hoursLeft <= 24) {
        reminderCode = 'due_1d'; title = 'Deadline approaching';
        message = `Complaint #${task.id} (${task.title}) is due within 24 hours.`;
      } else if (hoursLeft <= 72) {
        reminderCode = 'due_3d'; title = 'Deadline approaching';
        message = `Complaint #${task.id} (${task.title}) is due within 3 days.`;
      }
      if (!reminderCode) continue;
      const recipients = [...new Set([task.assigned_worker_id, ...admins.map(a => a.id)])];
      for (const userId of recipients) {
        const [inserted] = await db.execute(`INSERT IGNORE INTO reminder_events (complaint_id, user_id, reminder_code) VALUES (?, ?, ?)`, [task.id, userId, reminderCode]);
        if (inserted.affectedRows) {
          await db.execute(`INSERT INTO notifications (user_id, complaint_id, title, message, notification_type) VALUES (?, ?, ?, ?, ?)`, [userId, task.id, title, message, reminderCode === 'overdue' ? 'Overdue' : 'Deadline']);
        }
      }
    }
    console.log(`Deadline reminder check complete for ${tasks.length} active task(s).`);
  } catch (err) { console.error('Deadline reminder check failed:', err.message); }
}

db.query('SELECT 1').then(async () => {
  console.log('MySQL Database Connected Successfully!');
  await sendDeadlineReminders();
  setInterval(sendDeadlineReminders, 60 * 60 * 1000);
  app.listen(process.env.PORT || 5000, () => console.log('API running on port ' + (process.env.PORT || 5000)));
}).catch(err => { console.error('MySQL connection failed:', err.code, err.message, '\nCheck backend/.env, the MySQL service and schema.sql.'); process.exit(1); });
