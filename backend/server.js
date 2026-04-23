require('./config/loadEnv');
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const { testConnection, pool } = require('./config/db');
const { ensurePulseTables } = require('./controllers/pulseController');
const routes = require('./routes/index');
const consoleDeviceRoutes = require('./routes/consoleDevice');

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Gym console (Raspberry Pi) — mounted BEFORE /api CORS; paths are NOT under /api ──
const gymConsoleApp = express();
gymConsoleApp.use(cors({ origin: true, credentials: false }));
gymConsoleApp.use('/', consoleDeviceRoutes);
app.use('/gym-console', gymConsoleApp);

// ── CORS for user/trainer web app (JWT under /api) ─────────────────
const clientOrigin = process.env.CLIENT_URL || 'http://localhost:3000';
const extraOrigins = (process.env.DEVICE_CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const allowedBrowserOrigins = [clientOrigin, ...extraOrigins];

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (allowedBrowserOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
  })
);

// ── App API (member, trainer, admin — same login SPA) ─────────────
app.use('/api', routes);

// ── Health check ──────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date() }));

// ── 404 handler ───────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));

// ── Global error handler ──────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ── Cron jobs ─────────────────────────────────────────────────────

// Every day at 8AM: notify members whose membership expires in 3 days
cron.schedule('0 8 * * *', async () => {
  try {
    const expiring = await pool.query(
      "SELECT m.user_id FROM memberships m WHERE m.status='active' AND m.end_date = CURRENT_DATE + INTERVAL '3 days'"
    );
    for (const row of expiring.rows) {
      await pool.query(
        "INSERT INTO notifications (user_id, type, title, message, channel) VALUES ($1, 'membership_expiry', 'Membership expiring soon', 'Your membership expires in 3 days. Renew now to keep your access.', 'in_app')",
        [row.user_id]
      );
    }
    if (expiring.rows.length) console.log(`📬 Sent expiry notifications to ${expiring.rows.length} members`);
  } catch (err) {
    console.error('Cron error (expiry):', err.message);
  }
});

// Every day at midnight: expire memberships past end_date
cron.schedule('0 0 * * *', async () => {
  try {
    const result = await pool.query(
      "UPDATE memberships SET status='expired' WHERE status='active' AND end_date < CURRENT_DATE"
    );
    if (result.rowCount) console.log(`✅ Expired ${result.rowCount} memberships`);
  } catch (err) {
    console.error('Cron error (expire):', err.message);
  }
});

// ── Start server ──────────────────────────────────────────────────
const PORT = process.env.PORT || 5001;
testConnection()
  .then(() => ensurePulseTables())
  .then(() => {
  app
    .listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
      console.log(`📋 User/trainer API: http://localhost:${PORT}/api`);
      console.log(`🖥️  Gym console (Pi): http://localhost:${PORT}/gym-console`);
    })
    .on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(
          `❌ Port ${PORT} is already in use. Another process may be bound there (on macOS, AirPlay Receiver often uses :5000). Try PORT=5002 in .env or disable AirPlay Receiver.`
        );
      } else {
        console.error('❌ Server failed to start:', err.message);
      }
      process.exit(1);
    });
  });
