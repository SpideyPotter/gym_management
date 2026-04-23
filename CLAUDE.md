# GymPro — Gym Management System

Full-stack IoT-ready gym management system. React frontend, Node.js/Express backend, PostgreSQL database.

---

## Project Structure

```
gym-management/
├── CLAUDE.md
├── README.md
├── backend/
│   ├── server.js                  # Entry point — Express app + cron jobs
│   ├── .env.example               # Copy to .env and fill values
│   ├── config/
│   │   ├── db.js                  # PostgreSQL connection pool (pg)
│   │   └── schema.sql             # Full DB schema + seed data
│   ├── controllers/
│   │   ├── authController.js      # register, login, getMe, updateProfile
│   │   ├── memberController.js    # CRUD members, check-in, check-out
│   │   ├── classController.js     # Classes + bookings
│   │   ├── planController.js      # Membership plans + assignments
│   │   ├── paymentController.js   # Payment records + history
│   │   └── adminController.js     # Dashboard stats, staff, equipment
│   ├── middleware/
│   │   └── auth.js                # JWT protect + authorizeRoles()
│   └── routes/
│       └── index.js               # All API routes in one file
└── frontend/
    ├── public/index.html
    └── src/
        ├── index.js               # React entry point
        ├── App.jsx                # Router + protected routes
        ├── context/
        │   └── AuthContext.jsx    # Global auth state (login/logout/register)
        ├── utils/
        │   └── api.js             # Axios instance — auto-injects JWT token
        ├── components/
        │   └── shared/
        │       └── Layout.jsx     # Sidebar + nav (role-aware)
        └── pages/
            ├── auth/              # Login.jsx, Register.jsx
            ├── member/            # Dashboard, Classes, Bookings, Membership, Profile
            └── admin/             # Dashboard, Members, Classes, Payments, Staff, Equipment
```

---

## Common Commands

### Backend
```bash
cd backend
cp .env.example .env       # first time only
npm install
npm run dev                # nodemon, port 5000
npm start                  # production
```

### Frontend
```bash
cd frontend
npm install
npm start                  # CRA dev server, port 3000
npm run build              # production build
```

### Database
```bash
# Run schema (creates DB, all tables, seed data)
psql -U postgres -f backend/config/schema.sql

# Connect to DB
psql -U postgres -d gym_management

# Reset database completely
psql -U postgres -c "DROP DATABASE IF EXISTS gym_management;"
psql -U postgres -f backend/config/schema.sql
```

---

## Environment Variables (backend/.env)

```
PORT=5000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_password
DB_NAME=gym_management

JWT_SECRET=your_secret_key
JWT_EXPIRES_IN=7d

CLIENT_URL=http://localhost:3000
```

---

## Database — PostgreSQL

**IMPORTANT: The database is PostgreSQL, NOT MySQL.** The original schema was MySQL — it has been migrated to PostgreSQL.

Key differences to keep in mind when writing queries:
- Use `$1, $2, $3` placeholders (not `?`)
- Use `SERIAL` for auto-increment (not `AUTO_INCREMENT`)
- Use `pg` package (not `mysql2`)
- Boolean values are `TRUE/FALSE` (not `1/0`)
- JSON columns use `JSONB` (not `JSON`)
- Use `pool.query(sql, params)` — returns `{ rows }` (not `[rows]`)
- String concatenation uses `||` not `CONCAT()` where needed
- `CURRENT_TIMESTAMP` and `NOW()` both work
- Date arithmetic: `NOW() + INTERVAL '3 days'` (not `DATE_ADD`)

### Query pattern in controllers:
```js
// PostgreSQL — always destructure rows
const { rows } = await pool.query('SELECT * FROM users WHERE user_id = $1', [id]);
if (!rows.length) return res.status(404).json({ ... });
const user = rows[0];

// Insert and get back the new ID
const { rows: [newRow] } = await pool.query(
  'INSERT INTO users (name, email) VALUES ($1, $2) RETURNING *',
  [name, email]
);
```

### Schema overview (14 tables):
- `users` — all roles in one table (member / trainer / admin / super_admin)
- `admins` — extends users for admin-specific data
- `staff` — extends users for trainer/staff data
- `membership_plans` — plan templates (admin-managed)
- `memberships` — user ↔ plan assignments with dates and status
- `classes` — scheduled sessions with trainer + capacity
- `bookings` — member ↔ class bookings (unique constraint per user+class)
- `attendance` — IoT check-in log (method: qr_code / rfid / facial / manual)
- `payments` — payment records linked to memberships
- `workout_plans` — trainer-assigned plans for members (exercises stored as JSONB)
- `equipment` — gym equipment inventory
- `maintenance_requests` — equipment issue tracking
- `notifications` — in-app + email/SMS notification records
- `feedback` — member ratings for trainers and classes

### Default seed data:
- Admin: `admin@gym.com` / `Admin@123` (bcrypt hash in schema.sql)
- 5 membership plans (Basic Monthly → Standard Annual)
- 10 equipment items

---

## Auth & Roles

JWT is stored in `localStorage` on the frontend (key: `token`).

Roles: `member` | `trainer` | `admin` | `super_admin`

Role guards in `middleware/auth.js`:
```js
router.get('/admin/dashboard', protect, authorizeRoles('admin', 'super_admin'), handler);
```

Frontend protected routes in `App.jsx` — `<ProtectedRoute roles={['admin','super_admin']}>`.

After login, role determines redirect:
- `admin` / `super_admin` → `/admin/dashboard`
- `member` → `/dashboard`

---

## API Routes Summary

| Method | Endpoint | Roles |
|--------|----------|-------|
| POST | /api/auth/register | Public |
| POST | /api/auth/login | Public |
| GET | /api/auth/me | Any |
| PUT | /api/auth/profile | Any |
| PUT | /api/auth/password | Any |
| GET | /api/plans | Public |
| POST | /api/plans | Admin |
| PUT | /api/plans/:id | Admin |
| POST | /api/memberships/assign | Admin |
| GET | /api/memberships/my | Member |
| PATCH | /api/memberships/:id/cancel | Any |
| GET | /api/classes | Public |
| POST | /api/classes | Admin/Trainer |
| DELETE | /api/classes/:id | Admin |
| POST | /api/bookings | Member |
| GET | /api/bookings/my | Member |
| PATCH | /api/bookings/:id/cancel | Member |
| POST | /api/checkin | Member (IoT) |
| POST | /api/checkout | Member |
| GET | /api/attendance/my | Member |
| POST | /api/payments | Admin |
| GET | /api/payments/my | Member |
| GET | /api/payments | Admin |
| GET | /api/admin/dashboard | Admin |
| GET | /api/admin/staff | Admin |
| POST | /api/admin/staff | Admin |
| GET | /api/admin/equipment | Admin/Trainer |
| POST | /api/admin/equipment | Admin |
| PATCH | /api/admin/equipment/:id/status | Admin |
| POST | /api/admin/maintenance | Admin/Trainer |
| GET | /api/members | Admin |
| GET | /api/members/:id | Admin |
| PATCH | /api/members/:id/toggle | Admin |

---

## Workflows

### Adding a new API endpoint
1. Add the controller function in the relevant file under `backend/controllers/`
2. Import and wire it in `backend/routes/index.js`
3. Use `protect` middleware for all authenticated routes
4. Use `authorizeRoles(...)` for role-restricted routes
5. Always return `{ success: true/false, data/message }` shape

### Adding a new frontend page
1. Create the page in the correct folder under `frontend/src/pages/`
2. Add the route in `App.jsx` inside the correct `<ProtectedRoute>`
3. Add the nav link in `components/shared/Layout.jsx` under `memberNav` or `adminNav`
4. Use `API` from `utils/api.js` for all requests (never raw fetch)
5. Use `react-hot-toast` for success/error feedback

### Modifying the database schema
1. Write the `ALTER TABLE` or new `CREATE TABLE` in `backend/config/schema.sql`
2. Update the corresponding controller query placeholders (`$1`, `$2`...)
3. If adding a new table, add a section in this CLAUDE.md under the schema overview

---

## Code Conventions

- All API responses follow `{ success: bool, data?: any, message?: string }`
- Controllers use `try/catch` — always log errors with `console.error(err)`
- Frontend inline styles only (no CSS files) — style objects at bottom of each file
- No TypeScript — plain JS/JSX throughout
- React state with `useState` + `useEffect` — no Redux or Zustand
- Transactions: use `pool.connect()` → `client.query('BEGIN')` → `COMMIT/ROLLBACK` → `client.release()`

### PostgreSQL transaction pattern:
```js
const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query('INSERT INTO ...', [...]);
  await client.query('UPDATE ...', [...]);
  await client.query('COMMIT');
} catch (err) {
  await client.rollback();
  throw err;
} finally {
  client.release();
}
```

---

## IoT Integration Points

- `POST /api/checkin` — accepts `{ user_id, method }` where method is `qr_code | rfid | facial | manual`
- `PATCH /api/admin/equipment/:id/status` — sensor can auto-update equipment status
- `POST /api/admin/maintenance` — sensors can auto-create maintenance requests
- Attendance table logs `check_in_time`, `check_out_time`, and `method`

---

## Cron Jobs (backend/server.js)

- **Daily 8AM** — notify members expiring in 3 days → writes to `notifications` table
- **Daily midnight** — auto-expire memberships past `end_date` → sets `status = 'expired'`

---

## Known Gotchas

- `membership_plans.features` and `workout_plans.exercises` are stored as `JSONB` — parse with `JSON.parse()` on the frontend if they come back as strings
- `bookings` has a `UNIQUE(user_id, class_id)` constraint — handle the duplicate key error (PostgreSQL error code `23505`)
- When cancelling a booking, decrement `classes.current_enrolled` in the same transaction
- The `admins` and `staff` tables use `user_id` as FK to `users` — always join through `users` for name/email
- Frontend `proxy` in `package.json` is set to `http://localhost:5000` — so all `/api/...` calls go to the backend automatically in dev
