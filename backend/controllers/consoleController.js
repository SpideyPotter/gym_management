const speakeasy = require('speakeasy');
const { pool } = require('../config/db');
const { fetchGymStatusPayload, fetchGymTrafficPayload } = require('./pulseController');

const ALLOWED_FOCUS = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function focusNotes(training_focus) {
  if (!training_focus || typeof training_focus !== 'string') return null;
  const t = training_focus.trim();
  if (!ALLOWED_FOCUS.includes(t)) return null;
  return `focus:${t}`;
}

/** POST /gym-console/lookup — identify member before TOTP step */
const consoleLookup = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!email) {
      return res.status(400).json({ success: false, message: 'email required' });
    }

    const { rows } = await pool.query(
      `SELECT user_id, full_name, role, totp_enabled, is_active
       FROM users WHERE email = $1`,
      [email]
    );
    if (!rows.length) {
      return res.json({
        success: true,
        data: { found: false, message: 'No account for this email' },
      });
    }
    const u = rows[0];
    if (u.role !== 'member') {
      return res.json({
        success: true,
        data: { found: false, message: 'Not a gym member account' },
      });
    }
    if (!u.is_active) {
      return res.json({ success: true, data: { found: false, message: 'Account inactive' } });
    }

    const gid = req.consoleGym.gym_id;
    const mem = await pool.query(
      `SELECT membership_id FROM memberships m
       WHERE m.user_id = $1 AND m.status = 'active' AND m.end_date >= CURRENT_DATE
         AND (m.gym_id = $2 OR (m.gym_id IS NULL AND $2 = (SELECT MIN(gym_id) FROM gyms WHERE is_active = TRUE)))`,
      [u.user_id, gid]
    );
    if (!mem.rows.length) {
      return res.json({
        success: true,
        data: { found: false, message: 'No active membership at this gym' },
      });
    }

    res.json({
      success: true,
      data: {
        found: true,
        user_id: u.user_id,
        full_name: u.full_name,
        greeting_name: u.full_name.split(/\s+/)[0] || u.full_name,
        totp_required: !!u.totp_enabled,
        gym_name: req.consoleGym.name,
      },
    });
  } catch (err) {
    console.error('consoleLookup:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/** POST /gym-console/checkin — TOTP + muscle focus → attendance */
const consoleCheckIn = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const totp = String(req.body.totp || '').replace(/\s/g, '');
    const training_focus = req.body.training_focus;

    if (!email || !totp) {
      return res.status(400).json({ success: false, message: 'email and totp required' });
    }

    const { rows: users } = await pool.query(
      'SELECT user_id, full_name, role, totp_secret, totp_enabled, is_active FROM users WHERE email = $1',
      [email]
    );
    if (!users.length || users[0].role !== 'member' || !users[0].is_active) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }
    const u = users[0];
    const gid = req.consoleGym.gym_id;

    if (u.totp_enabled) {
      if (!u.totp_secret) {
        return res.status(403).json({ success: false, message: 'TOTP misconfigured for member' });
      }
      const valid = speakeasy.totp.verify({
        secret: u.totp_secret,
        encoding: 'base32',
        token: totp,
        window: 1,
      });
      if (!valid) {
        return res.status(401).json({ success: false, message: 'Invalid or expired code' });
      }
    } else {
      return res.status(403).json({
        success: false,
        message: 'Member must enable TOTP in the app before console check-in',
      });
    }

    const mem = await pool.query(
      `SELECT membership_id FROM memberships m
       WHERE m.user_id = $1 AND m.status = 'active' AND m.end_date >= CURRENT_DATE
         AND (m.gym_id = $2 OR (m.gym_id IS NULL AND $2 = (SELECT MIN(gym_id) FROM gyms WHERE is_active = TRUE)))`,
      [u.user_id, gid]
    );
    if (!mem.rows.length) {
      return res.status(403).json({ success: false, message: 'No active membership at this gym' });
    }

    const notes = focusNotes(training_focus);
    if (training_focus && !notes) {
      return res.status(400).json({
        success: false,
        message: `training_focus must be one of: ${ALLOWED_FOCUS.join(', ')}`,
      });
    }

    const ins = await pool.query(
      `INSERT INTO attendance (user_id, gym_id, method, notes)
       VALUES ($1, $2, 'totp_console', $3)
       RETURNING attendance_id, check_in_time`,
      [u.user_id, gid, notes]
    );

    res.status(201).json({
      success: true,
      message: `Welcome, ${(u.full_name || '').split(/\s+/)[0] || 'athlete'}!`,
      data: {
        attendance_id: ins.rows[0].attendance_id,
        check_in_time: ins.rows[0].check_in_time,
        training_focus: notes ? notes.replace(/^focus:/i, '') : null,
      },
    });
  } catch (err) {
    console.error('consoleCheckIn:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/** POST /gym-console/headcount — Pi reports live floor count + log row */
const consoleHeadcount = async (req, res) => {
  try {
    const gid = req.consoleGym.gym_id;
    const count = parseInt(req.body.count ?? req.body.headcount, 10);
    const online = req.body.online !== false;
    if (Number.isNaN(count) || count < 0) {
      return res.status(400).json({ success: false, message: 'Invalid count' });
    }

    await pool.query(
      `INSERT INTO gym_presence (gym_id, live_count, device_online, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (gym_id) DO UPDATE SET
         live_count = EXCLUDED.live_count,
         device_online = EXCLUDED.device_online,
         updated_at = NOW()`,
      [gid, count, online]
    );

    await pool.query(
      `INSERT INTO gym_headcount_log (gym_id, headcount, device_online) VALUES ($1, $2, $3)`,
      [gid, count, online]
    );

    res.json({ success: true, message: 'Headcount recorded' });
  } catch (err) {
    console.error('consoleHeadcount:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const listFocusOptions = (req, res) => {
  res.json({ success: true, data: { muscles: ALLOWED_FOCUS } });
};

/** GET /gym-console/pulse — GymPulse-style status + traffic (DB-backed, no JWT). */
const consolePulse = async (req, res) => {
  try {
    const gymId = req.consoleGym.gym_id;
    const [status, traffic] = await Promise.all([
      fetchGymStatusPayload(gymId),
      fetchGymTrafficPayload(gymId),
    ]);
    res.json({ success: true, data: { status, traffic } });
  } catch (err) {
    console.error('consolePulse:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  consoleLookup,
  consoleCheckIn,
  consoleHeadcount,
  consolePulse,
  listFocusOptions,
  ALLOWED_FOCUS,
};
