const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { ensurePulseTables } = require('../controllers/pulseController');

/**
 * Raspberry Pi / gym kiosk — routes under /gym-console (not /api).
 * X-Gym-Id + X-Console-Secret (plaintext matches bcrypt hash on gyms row).
 */
const consoleAuth = async (req, res, next) => {
  try {
    await ensurePulseTables();
    const gymId = parseInt(req.headers['x-gym-id'] || req.body.gym_id, 10);
    const secret = req.headers['x-console-secret'];
    if (!gymId || Number.isNaN(gymId) || !secret || typeof secret !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Console auth requires X-Gym-Id and X-Console-Secret headers',
      });
    }

    const { rows } = await pool.query(
      'SELECT gym_id, name, console_secret_hash, is_active FROM gyms WHERE gym_id = $1',
      [gymId]
    );
    if (!rows.length || !rows[0].is_active) {
      return res.status(404).json({ success: false, message: 'Gym not found or inactive' });
    }
    const row = rows[0];
    if (!row.console_secret_hash) {
      return res.status(403).json({
        success: false,
        message: 'Console not provisioned — generate a key in admin for this gym',
      });
    }

    const ok = await bcrypt.compare(secret.trim(), row.console_secret_hash);
    if (!ok) {
      return res.status(401).json({ success: false, message: 'Invalid console secret' });
    }

    req.consoleGym = { gym_id: row.gym_id, name: row.name };
    next();
  } catch (err) {
    console.error('consoleAuth:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { consoleAuth };
