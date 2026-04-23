const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { pool } = require('../config/db');

function slugify(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 78) || `gym-${Date.now()}`;
}

const listPublicGyms = async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT gym_id, name, slug, address FROM gyms WHERE is_active = TRUE ORDER BY name'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('listPublicGyms:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const listGyms = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT g.gym_id, g.name, g.slug, g.address, g.timezone, g.is_active, g.created_at,
              (g.console_secret_hash IS NOT NULL) AS console_configured
       FROM gyms g
       ORDER BY g.gym_id`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('listGyms:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const createGym = async (req, res) => {
  try {
    const { name, address, timezone } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: 'name required' });
    }
    let slug = req.body.slug ? String(req.body.slug).toLowerCase().slice(0, 80) : slugify(name);
    const exists = await pool.query('SELECT 1 FROM gyms WHERE slug = $1', [slug]);
    if (exists.rows.length) {
      slug = `${slug}-${crypto.randomBytes(3).toString('hex')}`;
    }

    const ins = await pool.query(
      `INSERT INTO gyms (name, slug, address, timezone)
       VALUES ($1, $2, $3, COALESCE($4, 'UTC'))
       RETURNING gym_id, name, slug, address, timezone, is_active, created_at`,
      [name.trim(), slug, address || null, timezone || null]
    );

    const g = ins.rows[0];
    await pool.query(
      `INSERT INTO gym_presence (gym_id, live_count, capacity, device_online)
       VALUES ($1, 0, 60, FALSE)
       ON CONFLICT (gym_id) DO NOTHING`,
      [g.gym_id]
    );

    res.status(201).json({ success: true, data: g });
  } catch (err) {
    console.error('createGym:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const listCoachesForGym = async (req, res) => {
  try {
    const gymId = parseInt(req.params.id, 10);
    const { rows } = await pool.query(
      `SELECT gc.gym_id, gc.staff_id, gc.since_date, u.full_name, u.email, s.specialization
       FROM gym_coaches gc
       JOIN staff s ON s.staff_id = gc.staff_id
       JOIN users u ON u.user_id = s.user_id
       WHERE gc.gym_id = $1
       ORDER BY u.full_name`,
      [gymId]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('listCoachesForGym:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const addCoachToGym = async (req, res) => {
  try {
    const gymId = parseInt(req.params.id, 10);
    const staffId = parseInt(req.body.staff_id, 10);
    if (!staffId) {
      return res.status(400).json({ success: false, message: 'staff_id required' });
    }

    const staff = await pool.query(
      `SELECT s.staff_id FROM staff s
       JOIN users u ON u.user_id = s.user_id
       WHERE s.staff_id = $1 AND u.role = 'trainer'`,
      [staffId]
    );
    if (!staff.rows.length) {
      return res.status(400).json({ success: false, message: 'staff_id must be a trainer' });
    }

    await pool.query(
      `INSERT INTO gym_coaches (gym_id, staff_id) VALUES ($1, $2)
       ON CONFLICT (gym_id, staff_id) DO NOTHING`,
      [gymId, staffId]
    );
    res.status(201).json({ success: true, message: 'Coach linked to gym' });
  } catch (err) {
    console.error('addCoachToGym:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const removeCoachFromGym = async (req, res) => {
  try {
    const gymId = parseInt(req.params.id, 10);
    const staffId = parseInt(req.params.staffId, 10);
    await pool.query('DELETE FROM gym_coaches WHERE gym_id = $1 AND staff_id = $2', [gymId, staffId]);
    res.json({ success: true, message: 'Coach removed from gym' });
  } catch (err) {
    console.error('removeCoachFromGym:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/** Issue a new console API secret (show once); Pi sends it as X-Console-Secret */
const provisionConsoleKey = async (req, res) => {
  try {
    const gymId = parseInt(req.params.id, 10);
    const plain = `gpc_${crypto.randomBytes(24).toString('base64url')}`;
    const hash = await bcrypt.hash(plain, 10);
    await pool.query('UPDATE gyms SET console_secret_hash = $1 WHERE gym_id = $2', [hash, gymId]);
    res.json({
      success: true,
      message: 'Store this secret on the Raspberry Pi only — it will not be shown again',
      data: { gym_id: gymId, console_secret: plain },
    });
  } catch (err) {
    console.error('provisionConsoleKey:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  listPublicGyms,
  listGyms,
  createGym,
  listCoachesForGym,
  addCoachToGym,
  removeCoachFromGym,
  provisionConsoleKey,
};
