# JalSankalp — Water Management System

JalSankalp is a React + TypeScript + Vite frontend with an Express + MySQL backend.
This update keeps the MySQL architecture and is designed to work with the existing
`jalsankalp_db` database rather than switching to SQLite.

## Before updating

1. Make a backup of `jalsankalp_db` in MySQL Workbench (Server → Data Export).
2. Keep your old project folder as a backup.
3. Do not share or commit `.env` files. Create them locally from the example files.

## Database upgrade

Open MySQL Workbench, select the `jalsankalp_db` connection, open
`database/upgrade_existing_mysql.sql`, and execute the full script. It adds missing
workflow fields/tables and expands the user role and complaint status enums. It does
not drop existing tables or delete existing rows. The script is safe to re-run.

The project expects the MySQL table/column names in the existing schema backup:
`users.id`, `complaints.id`, `departments.id/name`, `categories.id/name`, and the
existing `complaint_reports`, `notifications`, `worker_departments`, and
`worker_locations` tables.

## Important repair for User Dashboard and Assign Worker

If the User Dashboard shows **Server error** or Assign Worker fails, run this single complete repair script (not only the reminder-table script):

1. Open **MySQL Workbench** and connect to the same MySQL server used by the backend.
2. Open `database/repair_dashboard_and_assignment.sql` from this project.
3. Execute the **entire script**. It selects `jalsankalp_db`, adds missing workflow columns/tables if needed, and keeps existing users and complaints. Do not run it against a different schema.
4. At the bottom, check that the verification queries return the complaint workflow columns and all eight required tables.
5. In the backend terminal press `Ctrl+C`, then run `npm run dev` again from the `backend` folder.
6. Refresh the browser, log out/in, and test the User Dashboard. Then sign in as Admin and test Assign Worker with a worker mapped to the complaint's department.

The previous generic dashboard error now returns a database error code and message to help identify any remaining schema mismatch. The backend terminal also labels the failed User Dashboard query and Assign Worker query separately.

## Backend setup

Open a terminal in VS Code:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Edit `backend/.env` locally. Set your own MySQL password, a private `JWT_SECRET`
with at least 24 characters, and optionally your Gemini API key. Do not paste the
`.env` contents into chat or commit the file.

Required environment variables:

```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD
DB_NAME=jalsankalp_db
DB_PORT=3306
JWT_SECRET=REPLACE_WITH_A_PRIVATE_RANDOM_SECRET_AT_LEAST_24_CHARACTERS
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
ADMIN_REGISTRATION_CODE=SET_A_PRIVATE_INVITATION_CODE_OR_LEAVE_BLANK
CLIENT_URL=http://localhost:5173
DUPLICATE_RADIUS_METERS=200
```

Start the backend:

```powershell
npm run dev
```

Expected terminal messages include `MySQL Database Connected Successfully!` and
`API running on port 5000`.

## Frontend setup

Open a second VS Code terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open the Vite URL shown in the terminal, usually `http://localhost:5173`.

## Roles and workflow

- Registration offers User and Admin options. User registration is public; Admin self-registration requires the private `ADMIN_REGISTRATION_CODE` configured only in the backend environment. Leave it blank to disable public admin registration. Existing admins can also create additional admins through the protected admin endpoint.
- Worker registration is not public. Admins create worker accounts from the Workers tab and assign one or more departments.
- The migration creates status-history and reminder-event tables and adds completion/rejection remarks without deleting existing complaint or user rows.
- Complaints can be assigned only to a worker mapped to the complaint's department
  (when the category has a department mapping).
- Assignment includes High / Medium / Low priority and a 15- or 21-day deadline.
- Workers can start a task, share GPS location while working, and upload a resolution
  proof photo. They cannot mark a complaint Resolved themselves.
- Admins approve or reject proof. Only approval changes the complaint to Resolved
  and notifies the citizen.
- Deadline reminders are checked at startup and hourly while the backend is running. A reminder is created once per recipient and event (3 days before, 24 hours before, and overdue), using a unique MySQL reminder-event key to prevent duplicates.
- Users, workers and admins can open Notifications from the top navigation.

## Notes

- Address search and map reverse-geocoding use OpenStreetMap Nominatim; an internet
  connection is required for map tiles and geocoding.
- Gemini analysis requires a valid `GEMINI_API_KEY` in `backend/.env`.
- Uploaded images are stored under `backend/uploads`. Worker completion requires a proof image and completion remarks; only an admin can approve or reject the proof. The citizen timeline is stored in `complaint_status_history`.
- Live worker GPS sharing requires browser location permission and a secure context
  (localhost is allowed during development).
- Existing data remains in your local MySQL database. The migration script does not
  import or replace users, complaints, or passwords.

## First-time accounts and role setup

1. Start MySQL and import the schema/migration as described above.
2. Start the backend and frontend, then register a normal User account from the Register page.
3. To enable the Register as Admin option, set a private `ADMIN_REGISTRATION_CODE` in `backend/.env` and restart the backend. Share this code only with a trusted administrator. If the variable is blank, admin self-registration stays disabled. You can also create another admin from an authenticated admin session.
4. Sign in as Admin and create Worker accounts from the Workers section. Choose at least one department for every worker.
5. Sign in with each role using the Login as selector. The backend token contains the role read from MySQL; the frontend role selector is only a convenience check and does not grant privileges.

There are no hardcoded demo credentials. Use locally created accounts and do not commit or share `.env` files.

## Worker complaint location map

In the Worker Dashboard, use **View Location on Map** on an assigned complaint. The map opens with a pin at the complaint's saved location; selecting the pin displays the saved street/address text. The address is also printed below the map. Google Maps navigation uses the saved address (with coordinates only as a fallback), while OpenStreetMap uses the saved map point and displays the address pin. Latitude/longitude are retained in the database for accurate map placement and distance calculations; they are not shown as the worker-facing location label.

## Assignment failure diagnostics

The assignment endpoint validates that the selected worker exists, has the department mapped to the complaint category, and that the complaint is still assignable. It then updates assignment, priority and deadline and creates status/notification records in one transaction. The deadline interval is now generated only from the validated 15/21-day choices. If an assignment still fails, the Admin Dashboard now displays the MySQL error code/message returned by the backend, and the backend terminal logs the same database error. Share that exact error (without credentials or `.env` values) to identify any remaining database-specific issue.

## Fix: `reminder_events` table missing

If the Admin Dashboard displays `ER_NO_SUCH_TABLE` for `jalsankalp_db.reminder_events`, the database upgrade was not fully applied. In MySQL Workbench, select `jalsankalp_db`, open `database/fix_missing_reminder_events.sql`, execute the complete script, and confirm that `SHOW TABLES LIKE 'reminder_events';` returns the table. Then restart the backend and retry worker assignment. This creates only the missing reminder tracking table and preserves existing users and complaints. The full `database/upgrade_existing_mysql.sql` also creates this table, but this small repair script is provided for databases where the earlier upgrade stopped before that statement.

## Admin worker creation and complaint assignment troubleshooting

If the Admin Dashboard opens but worker creation or assignment fails:

1. Start MySQL in MySQL Workbench and confirm the active schema is `jalsankalp_db`.
2. Open `database/upgrade_existing_mysql.sql` in MySQL Workbench and execute the entire script. This is the migration that adds the `worker` role, `departments`, `categories`, `worker_departments`, status history and reminder-event tables required by these operations. It is designed to be re-runnable and does not delete existing user or complaint rows.
3. Restart the backend (`Ctrl+C`, then `npm run dev`) and sign out/in as an Admin so the browser has a fresh admin JWT.
4. Create at least one department in the Admin → Departments tab.
5. Open Admin → Workers, create a worker and select at least one department. The new worker should appear in the Registered Workers list.
6. To change a worker's department later, use the department checkboxes on that worker's card and click **Save Departments**.
7. Open Admin → Complaints. The worker dropdown now shows only workers mapped to a department associated with that complaint category. Select the worker, priority and 15/21-day deadline, then click **Assign Worker**.

Useful checks to run in MySQL Workbench:

```sql
USE jalsankalp_db;

SHOW COLUMNS FROM users LIKE 'role';

SELECT id, full_name, email, role
FROM users
WHERE role = 'worker'
ORDER BY id DESC;

SELECT
  u.full_name AS worker,
  d.name AS department
FROM worker_departments wd
JOIN users u ON u.id = wd.worker_id
JOIN departments d ON d.id = wd.department_id
ORDER BY u.full_name, d.name;

SELECT c.id, c.title, c.category, c.status, c.assigned_worker_id,
       c.priority, c.deadline_days, c.deadline_at
FROM complaints c
ORDER BY c.id DESC;
```

If the backend returns a database setup message, run the migration before trying again. If the error persists after migration, copy the exact response shown in the Admin Dashboard and the matching backend terminal error; do not share `.env` contents or passwords.

## Manual workflow test checklist

- Register a User and verify the row has role `user` in MySQL.
- Register an Admin with the private invitation code (or verify it is disabled when the code is blank); verify the row has role `admin`.
- Create a Worker from the Admin dashboard and assign a department; verify the role and `worker_departments` rows in MySQL.
- Submit a complaint with a selected map result and image; verify the saved address and coordinates.
- Assign a department-matched worker, priority and 15/21-day deadline; verify the worker sees the task ordered by priority.
- Start work, optionally allow browser GPS sharing, then upload a proof image and completion remarks.
- Verify that the complaint enters `Pending Verification`; approve it as Admin and confirm the citizen receives a notification and can view the proof and timeline.
- Repeat the proof workflow and reject it; confirm it returns to `In Progress`, the worker receives the rejection reason, and a replacement proof can be submitted.
- Test deadline notifications by using a development deadline that falls inside the 72-hour/24-hour windows; the backend scheduler runs once on startup and hourly while the server remains running.

## Verification status and limitations for this delivery

- Backend JavaScript syntax check after the worker-management fixes: passed.
- Frontend TS/TSX transpile syntax check after the Admin Dashboard fixes: passed.
- Mock controller tests: passed for worker creation, valid department assignment, and rejection of a worker mapped to the wrong department.
- Full frontend type-check and production bundle: not re-run after these changes because dependency installation timed out in this environment. Run `npm ci` and `npm run build` on the Windows development machine to verify the complete frontend build.
- Live MySQL integration and browser end-to-end testing: not available in this environment. The mock tests do not replace testing against your actual MySQL database.
- MySQL integration and end-to-end role/complaint workflow: not verified in this environment because no MySQL server accepted a local connection. Import the migration and run the manual checklist against your MySQL Workbench database before treating the system as production-ready.
- Nominatim, map tiles and Gemini depend on internet access and their respective service availability/API key.
- Reminder checks run only while the Node backend process is running. For always-on reminders, host the backend on an always-on server or configure a process manager/service.


### Worker: View Location on Map
- The worker dashboard's **View Location on Map** action first searches the saved complaint address and places a visible pin at the matched address on the OpenStreetMap view.
- The address is displayed as text and is also used as the destination for Google Maps directions.
- Saved latitude/longitude values are used internally for map positioning and only as a fallback if address lookup is unavailable or cannot find a match.
- Address lookup requires an internet connection to the OpenStreetMap Nominatim service. If lookup fails and saved coordinates are available, the dashboard shows the saved complaint pin and explains that it is a fallback.


### Fix: JWT_SECRET not detected
The backend now loads `backend/.env` using an absolute path based on `server.js`, so it works whether the terminal is opened in the project root or the backend folder. On Windows, confirm the file is named exactly `.env` (not `.env.txt`). Generate a private value with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and set `JWT_SECRET=` followed by that value. Never share the secret.


### Fix: User Dashboard and Assign Worker database errors

If the backend reports `Unknown column 'c.completion_remarks'` or `Table 'jalsankalp_db.reminder_events' doesn't exist`, open `database/fix_dashboard_assignment_errors.sql` in MySQL Workbench, select/confirm the `jalsankalp_db` schema, and execute the complete script. It adds only missing complaint remarks columns and the missing reminder table; it does not drop or reset existing records. Confirm the final output shows `completion_remarks` and `reminder_events`. Then restart the backend with `npm run dev`.


## Admin Database Management

The Admin Dashboard includes a **Database Management** tab. It is protected by the existing JWT authentication and admin-role middleware. It provides a read-only overview of the configured MySQL database, counts for supported JalSankalp tables, and searchable record previews (up to 50 rows per request). User password fields are excluded. The frontend never connects directly to MySQL and no database credentials are sent to the browser.

If a table is not present in the current MySQL schema, it will not appear in the table list. Run the matching SQL files in the `database` folder to bring the schema up to date.
