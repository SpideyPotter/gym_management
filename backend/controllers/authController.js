const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

const generateToken = (user_id, role) => {
  return jwt.sign({ user_id, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

// POST /api/auth/register
const register = async (req, res) => {
  try {
    const {
      full_name,
      email,
      phone,
      password,
      date_of_birth,
      gender,
      address,
      emergency_contact,
      account_role,
    } = req.body;

    if (!full_name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email and password are required' });
    }

    const role = account_role === 'user' ? 'user' : 'member';

    const existing = await pool.query('SELECT user_id FROM users WHERE email = $1', [email]);
    if (existing.rows.length) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, date_of_birth, gender, address, emergency_contact)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING user_id`,
      [
        full_name,
        email,
        phone || null,
        password_hash,
        role,
        date_of_birth || null,
        gender || null,
        address || null,
        emergency_contact || null,
      ]
    );

    const user_id = result.rows[0].user_id;
    const token = generateToken(user_id, role);

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      token,
      user: { user_id, full_name, email, role },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/auth/login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password required' });
    }

    const result = await pool.query(
      'SELECT user_id, full_name, email, password_hash, role, is_active, profile_photo FROM users WHERE email = $1',
      [email]
    );

    if (!result.rows.length) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Account is deactivated. Contact admin.' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const token = generateToken(user.user_id, user.role);

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        user_id: user.user_id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        profile_photo: user.profile_photo,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/auth/me
const getMe = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.user_id, u.full_name, u.email, u.phone, u.role, u.profile_photo,
              u.date_of_birth, u.gender, u.address, u.emergency_contact, u.created_at,
              u.totp_enabled,
              m.membership_id, m.status AS membership_status, m.end_date, m.gym_id,
              mp.plan_name, g.name AS gym_name
       FROM users u
       LEFT JOIN memberships m ON u.user_id = m.user_id AND m.status = 'active'
       LEFT JOIN membership_plans mp ON m.plan_id = mp.plan_id
       LEFT JOIN gyms g ON m.gym_id = g.gym_id
       WHERE u.user_id = $1`,
      [req.user.user_id]
    );

    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    console.error('GetMe error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PUT /api/auth/update-profile
const updateProfile = async (req, res) => {
  try {
    const { full_name, phone, date_of_birth, gender, address, emergency_contact } = req.body;

    await pool.query(
      `UPDATE users SET full_name=$1, phone=$2, date_of_birth=$3, gender=$4, address=$5, emergency_contact=$6
       WHERE user_id=$7`,
      [full_name, phone || null, date_of_birth || null, gender || null, address || null, emergency_contact || null, req.user.user_id]
    );

    res.json({ success: true, message: 'Profile updated successfully' });
  } catch (err) {
    console.error('UpdateProfile error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PUT /api/auth/change-password
const changePassword = async (req, res) => {
  try {
    const { current_password, new_password } = req.body;

    const result = await pool.query('SELECT password_hash FROM users WHERE user_id = $1', [req.user.user_id]);
    const isMatch = await bcrypt.compare(current_password, result.rows[0].password_hash);

    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    }

    const new_hash = await bcrypt.hash(new_password, 10);
    await pool.query('UPDATE users SET password_hash = $1 WHERE user_id = $2', [new_hash, req.user.user_id]);

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    console.error('ChangePassword error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { register, login, getMe, updateProfile, changePassword };
