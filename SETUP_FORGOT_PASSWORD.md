# JalSankalp – Forgot Password setup

This change extends the existing React/Vite + Express + MySQL application. It uses the existing `users` table for User, Admin and Worker accounts.

## 1. Install backend dependencies

```bash
cd backend
npm install
```

`npm install` will create a fresh `package-lock.json` including Nodemailer. The previous backend lockfile could not be refreshed in this build environment because the npm registry connection timed out. Do not use `npm ci` until that lockfile has been generated and committed.

## 2. Configure backend environment

Copy `backend/.env.example` to `backend/.env`, then set the values for your own machine:

- `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT`: existing MySQL connection.
- `JWT_SECRET`: a long, random secret (at least 24 characters).
- `SMTP_USER`: your Gmail address.
- `SMTP_PASS`: your Google 16-character App Password.
- `SMTP_FROM`: normally the same Gmail address as `SMTP_USER`.
- Keep `GEMINI_API_KEY` and `ADMIN_REGISTRATION_CODE` if you use those existing features.

Never commit or share `backend/.env`.

## 3. Create a Gmail App Password

1. Sign in to the Google Account that will send JalSankalp OTP messages.
2. Enable 2-Step Verification in Google Account → Security.
3. Open Google Account → Security → App passwords (or visit `https://myaccount.google.com/apppasswords`).
4. Create an app password for JalSankalp (Google may ask you to sign in again).
5. Copy the generated 16-character app password into `SMTP_PASS` in `backend/.env`. Google may display it with spaces; enter it without spaces.
6. Do not use your normal Gmail password. Do not share the App Password with anyone.

Google only shows App Passwords when the account and security configuration are eligible. If the option is unavailable, use an eligible Google account or your organisation's approved SMTP relay.

SMTP defaults:
```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_16_character_gmail_app_password
SMTP_FROM=your_email@gmail.com
```

## 4. Apply the MySQL migration

Back up your database first. Then run `database/forgot_password_otp_migration.sql` in MySQL Workbench while connected to the same `jalsankalp_db` used by the backend.

The migration creates only `password_reset_otps`, with a foreign key to `users(id)`. It does not update or delete existing user, admin, worker or complaint rows.

## 5. Run the application

Backend terminal:
```bash
cd backend
npm install
npm run dev
```

Frontend terminal:
```bash
cd frontend
npm install
npm run dev
```

If your API is not at `http://localhost:5000/api`, update `frontend/.env` (copy `frontend/.env.example`) and set `VITE_API_URL` to your API base URL. Restart Vite after changing environment variables.

## 6. Password recovery flow

1. Open Login → Forgot Password?.
2. Enter the registered email address.
3. Enter the six-digit code from Gmail within five minutes.
4. Set and confirm the new password.
5. Return to Login and sign in with the new password.

The same flow works for all three roles because all roles are stored in the existing `users` table. No role selector is required on the recovery page.

## Security behaviour

- OTP is generated on the server using a cryptographically secure random generator.
- Only a bcrypt hash of the OTP is stored.
- OTP expires after five minutes, is single-use, and is limited to five failed attempts.
- Resend cooldown is 60 seconds.
- Request, resend, verify and reset endpoints have per-IP rate limits.
- A random, one-time reset token is issued only after OTP verification; only its SHA-256 hash is stored.
- Password updates use bcrypt and parameterized MySQL statements.
- Public OTP request responses do not disclose whether an email is registered.
- Rate limiting is in-memory and per backend process. For multi-instance/cluster deployment, replace it with a shared store such as Redis.

## Testing status and limitations

The automated checks performed for this delivered archive are listed in the accompanying final response. Real Gmail delivery and end-to-end database/password-reset tests require your own SMTP App Password and a running MySQL instance with the migration applied. Do not interpret a successful frontend build or syntax check as proof of live email delivery.
