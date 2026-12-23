const crypto = require('crypto');
const bcrypt = require('bcrypt');
const nodemailer = require('nodemailer');
const db = require('../config/db');

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const GENERIC_MESSAGE = 'If an account exists for this email, an OTP has been sent.';

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 150;
}

function mailer() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS || !SMTP_FROM) {
    throw new Error('SMTP configuration is incomplete.');
  }
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
}

async function createAndSendOtp(email) {
  const [[user]] = await db.execute(
    'SELECT id, email, full_name FROM users WHERE email = ? LIMIT 1',
    [email]
  );

  // Do not reveal whether an account exists.
  if (!user) return;

  const [[latest]] = await db.execute(
    `SELECT id, resend_after FROM password_reset_otps
     WHERE user_id = ? AND used_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [user.id]
  );

  const now = Date.now();
  if (latest && latest.resend_after && new Date(latest.resend_after).getTime() > now) {
    return;
  }

  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(now + OTP_TTL_MS);
  const resendAfter = new Date(now + RESEND_COOLDOWN_MS);

  // Invalidate older outstanding requests before creating a fresh request.
  await db.execute(
    `UPDATE password_reset_otps SET used_at = CURRENT_TIMESTAMP
     WHERE user_id = ? AND used_at IS NULL`,
    [user.id]
  );
  await db.execute(
    `INSERT INTO password_reset_otps
     (user_id, email, otp_hash, attempts, expires_at, resend_after)
     VALUES (?, ?, ?, 0, ?, ?)`,
    [user.id, email, otpHash, expiresAt, resendAfter]
  );

  try {
    const info = await mailer().sendMail({
      from: process.env.SMTP_FROM,
      to: user.email,
      subject: 'Your JalSankalp password reset OTP',
      text: `Hello ${user.full_name || 'JalSankalp user'},\n\nYour password reset OTP is ${otp}.\nIt expires in 5 minutes. Do not share this code with anyone.\n\nIf you did not request this, you can ignore this email.`,
      html: `<p>Hello ${String(user.full_name || 'JalSankalp user').replace(/[&<>"']/g, '')},</p><p>Your JalSankalp password reset OTP is:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${otp}</p><p>This code expires in <b>5 minutes</b>. Do not share it with anyone.</p><p>If you did not request this, you can ignore this email.</p>`
    });

    console.log('[OTP DEBUG] SMTP accepted:', info.accepted);
    console.log('[OTP DEBUG] SMTP rejected:', info.rejected);
    console.log('[OTP DEBUG] Message ID:', info.messageId);
  } catch (err) {
    // Keep the public response identical for existing and non-existing addresses.
    console.error('[OTP DEBUG] Email delivery failed:', err.message);
  }
}

exports.requestOtp = async (req, res) => {
  const email = normalizeEmail(req.body && req.body.email);
  if (!validEmail(email)) return res.status(400).json({ message: 'Enter a valid email address.' });
  try {
    await createAndSendOtp(email, req);
    return res.status(202).json({ message: GENERIC_MESSAGE });
  } catch (err) {
    console.error('Password reset request failed:', err.message);
    return res.status(202).json({ message: GENERIC_MESSAGE });
  }
};

exports.resendOtp = exports.requestOtp;

exports.verifyOtp = async (req, res) => {
  const email = normalizeEmail(req.body && req.body.email);
  const otp = String((req.body && req.body.otp) || '').trim();
  if (!validEmail(email) || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ message: 'Enter the registered email and a valid six-digit OTP.' });
  }

  try {
    const [[request]] = await db.execute(
      `SELECT id, user_id, otp_hash, attempts, expires_at, used_at
       FROM password_reset_otps
       WHERE email = ? AND used_at IS NULL AND otp_hash <> ''
       ORDER BY id DESC LIMIT 1`,
      [email]
    );

    if (!request) return res.status(400).json({ message: 'OTP is invalid or has expired. Request a new OTP.' });
    if (new Date(request.expires_at).getTime() <= Date.now()) {
      await db.execute('UPDATE password_reset_otps SET used_at = CURRENT_TIMESTAMP WHERE id = ?', [request.id]);
      return res.status(400).json({ message: 'OTP has expired. Request a new OTP.' });
    }
    if (request.attempts >= MAX_ATTEMPTS) {
      await db.execute('UPDATE password_reset_otps SET used_at = CURRENT_TIMESTAMP WHERE id = ?', [request.id]);
      return res.status(429).json({ message: 'Too many incorrect OTP attempts. Request a new OTP.' });
    }

    const matches = await bcrypt.compare(otp, request.otp_hash);
    if (!matches) {
      const attempts = request.attempts + 1;
      await db.execute(
        'UPDATE password_reset_otps SET attempts = ?, used_at = IF(? >= ?, CURRENT_TIMESTAMP, used_at) WHERE id = ?',
        [attempts, attempts, MAX_ATTEMPTS, request.id]
      );
      return res.status(attempts >= MAX_ATTEMPTS ? 429 : 400).json({
        message: attempts >= MAX_ATTEMPTS
          ? 'Too many incorrect OTP attempts. Request a new OTP.'
          : `Incorrect OTP. ${MAX_ATTEMPTS - attempts} attempt(s) remaining.`
      });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    await db.execute(
      `UPDATE password_reset_otps SET otp_hash = '', reset_token_hash = ?, verified_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [tokenHash, request.id]
    );
    return res.json({ message: 'OTP verified successfully.', resetToken });
  } catch (err) {
    console.error('OTP verification failed:', err.message);
    return res.status(500).json({ message: 'Unable to verify OTP right now. Please try again.' });
  }
};

exports.resetPassword = async (req, res) => {
  const email = normalizeEmail(req.body && req.body.email);
  const resetToken = String((req.body && req.body.resetToken) || '');
  const password = String((req.body && req.body.password) || '');
  const confirmPassword = String((req.body && req.body.confirmPassword) || '');

  if (!validEmail(email) || !/^[a-f0-9]{64}$/i.test(resetToken)) {
    return res.status(400).json({ message: 'Your reset session is invalid. Please verify a new OTP.' });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: 'Password must contain between 8 and 128 characters.' });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ message: 'Passwords do not match.' });
  }

  const tokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT id, user_id FROM password_reset_otps
       WHERE email = ? AND reset_token_hash = ? AND verified_at IS NOT NULL
         AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP
       ORDER BY id DESC LIMIT 1 FOR UPDATE`,
      [email, tokenHash]
    );
    if (!rows.length) {
      await connection.rollback();
      return res.status(400).json({ message: 'Reset session is invalid or expired. Please verify a new OTP.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await connection.execute('UPDATE users SET password = ? WHERE id = ?', [passwordHash, rows[0].user_id]);
    await connection.execute(
      'UPDATE password_reset_otps SET used_at = CURRENT_TIMESTAMP, reset_token_hash = NULL WHERE user_id = ? AND used_at IS NULL',
      [rows[0].user_id]
    );
    await connection.commit();
    return res.json({ message: 'Password reset successfully. You can now log in with your new password.' });
  } catch (err) {
    await connection.rollback();
    console.error('Password reset failed:', err.message);
    return res.status(500).json({ message: 'Unable to reset password right now. Please try again.' });
  } finally {
    connection.release();
  }
};
