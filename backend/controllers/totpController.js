const speakeasy = require('speakeasy');
const { pool } = require('../config/db');

/** POST /api/auth/totp/start — returns secret + otpauth URL (not saved until confirm) */
const totpStart = async (req, res) => {
  try {
    if (req.user.role !== 'member') {
      return res.status(403).json({
        success: false,
        message: 'Only gym members can enable console check-in TOTP',
      });
    }

    const secret = speakeasy.generateSecret({
      name: `GymPro (${req.user.email || req.user.user_id})`,
      length: 20,
    });

    res.json({
      success: true,
      data: {
        secret_base32: secret.base32,
        otpauth_url: secret.otpauth_url,
      },
    });
  } catch (err) {
    console.error('totpStart:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/** POST /api/auth/totp/confirm — verify code then persist secret */
const totpConfirm = async (req, res) => {
  try {
    const { secret_base32, token } = req.body;
    if (!secret_base32 || !token) {
      return res.status(400).json({ success: false, message: 'secret_base32 and token required' });
    }
    if (req.user.role !== 'member') {
      return res.status(403).json({ success: false, message: 'Only members can enable TOTP' });
    }

    const ok = speakeasy.totp.verify({
      secret: secret_base32,
      encoding: 'base32',
      token: String(token).replace(/\s/g, ''),
      window: 1,
    });
    if (!ok) {
      return res.status(400).json({ success: false, message: 'Invalid code — try again' });
    }

    await pool.query(
      'UPDATE users SET totp_secret = $1, totp_enabled = TRUE WHERE user_id = $2',
      [secret_base32, req.user.user_id]
    );

    res.json({ success: true, message: 'TOTP enabled — you can check in at the gym console' });
  } catch (err) {
    console.error('totpConfirm:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/** POST /api/auth/totp/disable — clear TOTP (requires password) */
const totpDisable = async (req, res) => {
  try {
    const bcrypt = require('bcryptjs');
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ success: false, message: 'password required' });
    }

    const { rows } = await pool.query('SELECT password_hash FROM users WHERE user_id = $1', [
      req.user.user_id,
    ]);
    const match = await bcrypt.compare(password, rows[0].password_hash);
    if (!match) {
      return res.status(400).json({ success: false, message: 'Incorrect password' });
    }

    await pool.query(
      'UPDATE users SET totp_secret = NULL, totp_enabled = FALSE WHERE user_id = $1',
      [req.user.user_id]
    );
    res.json({ success: true, message: 'TOTP disabled' });
  } catch (err) {
    console.error('totpDisable:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { totpStart, totpConfirm, totpDisable };
