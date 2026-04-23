# GymPro — Gym Management System

A full-stack gym management system built with **React + Node.js + MySQL**.

---

## Project Structure

```
gym-management/
├── backend/          Node.js + Express API
│   ├── config/
│   │   ├── db.js         MySQL connection pool
│   │   └── schema.sql    Full database schema + seed data
│   ├── controllers/      Route handlers
│   ├── middleware/
│   │   └── auth.js       JWT + role-based auth
│   ├── routes/
│   │   └── index.js      All API routes
│   ├── .env.example      Environment variables template
│   └── server.js         Entry point
│
└── frontend/         React app
    └── src/
        ├── context/      AuthContext (global auth state)
        ├── pages/
        │   ├── auth/     Login, Register
        │   ├── member/   Dashboard, Classes, Bookings, Membership, Profile
        │   └── admin/    Dashboard, Members, Classes, Payments, Staff, Equipment
        ├── components/
        │   └── shared/   Layout (sidebar + nav)
        └── utils/
            └── api.js    Axios instance with JWT
```

---

## Quick Setup

### 1. Database

```bash
mysql -u root -p < backend/config/schema.sql
```

This creates the `gym_management` database with all 14 tables and seed data:
- Default admin: `admin@gym.com` / `Admin@123`
- 5 membership plans
- 10 equipment items

### 2. Backend

```bash
cd backend
cp .env.example .env
# Edit .env — set DB_PASSWORD and JWT_SECRET
npm install
npm run dev       # runs on http://localhost:5001 (5000 is often taken by macOS AirPlay)
```

### 3. Frontend

```bash
cd frontend
npm install
npm start         # runs on http://localhost:3000
```

---

## Default Credentials

| Role        | Email              | Password   |
|-------------|-------------------|------------|
| Super Admin | admin@gym.com      | Admin@123  |
| Member      | (register yourself)| —          |

---

## API Endpoints

| Method | Endpoint                        | Access       |
|--------|---------------------------------|--------------|
| POST   | /api/auth/register              | Public       |
| POST   | /api/auth/login                 | Public       |
| GET    | /api/auth/me                    | Any logged in|
| GET    | /api/plans                      | Public       |
| GET    | /api/classes                    | Public       |
| POST   | /api/bookings                   | Member       |
| GET    | /api/bookings/my                | Member       |
| POST   | /api/checkin                    | Member       |
| GET    | /api/memberships/my             | Member       |
| GET    | /api/admin/dashboard            | Admin        |
| GET    | /api/members                    | Admin        |
| POST   | /api/admin/staff                | Admin        |
| GET    | /api/admin/equipment            | Admin        |
| GET    | /api/payments                   | Admin        |

---

## Features

- **Member portal** — register, view/book classes, check membership & payments, profile management
- **Admin panel** — dashboard with KPIs, member management, staff/trainer management, class scheduling, payment tracking, equipment management
- **JWT auth** — role-based access (member / trainer / admin / super_admin)
- **IoT ready** — `/api/checkin` endpoint accepts `method: qr_code | rfid | facial | manual`
- **Cron jobs** — auto-expire memberships daily, send expiry notifications 3 days before
- **Notifications** — in-app notification system (schema + backend ready)

---

## Tech Stack

- **Frontend**: React 18, React Router v6, Axios, react-hot-toast
- **Backend**: Node.js, Express, mysql2, bcryptjs, jsonwebtoken, node-cron
- **Database**: MySQL 8+
