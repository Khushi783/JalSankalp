# JalSankalp
Smart water complaint reporting. React + Vite + TypeScript, Express, MySQL, Leaflet/OpenStreetMap.
Included: register, login (JWT, bcrypt), map location, complaint with photo, dashboard, duplicate detection.
Not yet built: home page, admin dashboard, Gemini analysis, address search, charts, sidebar.

## Folders
`frontend/` (React), `backend/` (API), `database/schema.sql`.

## 1. Install
Node.js 20 LTS or newer, MySQL Server 8 with Workbench (remember the root password), VS Code.
Unzip, then in VS Code: File > Open Folder > JalSankalp.

## 2. Database
If you already have `jalsankalp_db` with older tables, back it up, then run `DROP DATABASE jalsankalp_db;` (this deletes its data).
In Workbench: File > Open SQL Script > database/schema.sql > click the lightning icon.

## 3. Backend (terminal 1, starting in JalSankalp)
    cd backend
    npm install
    copy .env.example .env
Edit `.env`: set DB_PASSWORD and a long random JWT_SECRET. Then `npm run dev`.
You should see "MySQL Database Connected Successfully!".

## 4. Frontend (terminal 2, starting in JalSankalp)
    cd frontend
    npm install
    copy .env.example .env
    npm run dev
Open http://localhost:5173

## 5. Test
Register, log in, report an issue. Then in Workbench:

    USE jalsankalp_db;
    SELECT id, full_name, email FROM users;
    SELECT * FROM complaints;
    SELECT * FROM duplicate_complaints;

## API
- POST /api/auth/register, POST /api/auth/login
- GET /api/auth/profile, GET /api/complaints, POST /api/complaints (need `Authorization: Bearer <token>`)

## Common errors
- ER_ACCESS_DENIED_ERROR: wrong DB_PASSWORD.
- ECONNREFUSED: start the MySQL80 service in Windows Services.
- ER_BAD_DB_ERROR: run schema.sql.
- "npm.ps1 cannot be loaded": use a Command Prompt terminal in VS Code instead of PowerShell.
- Port 5173 busy: close the other Vite terminal.
