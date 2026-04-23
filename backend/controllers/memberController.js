const { pool } = require('../config/db');

async function distinctActiveGymIds(userId) {
  const { rows } = await pool.query(
    `SELECT COALESCE(m.gym_id, (SELECT MIN(gym_id) FROM gyms WHERE is_active = TRUE)) AS gym_id
     FROM memberships m
     WHERE m.user_id = $1 AND m.status = 'active' AND m.end_date >= CURRENT_DATE`,
    [userId]
  );
  return [...new Set(rows.map((r) => r.gym_id).filter((id) => id != null))];
}

// GET /api/members — admin: all members
const getAllMembers = async (req, res) => {
  try {
    const { search, status, plan_id, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    let where = ["u.role = 'member'"];
    const params = [];
    let idx = 1;

    if (search) {
      where.push(`(u.full_name ILIKE $${idx} OR u.email ILIKE $${idx + 1} OR u.phone ILIKE $${idx + 2})`);
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      idx += 3;
    }
    if (status)  { where.push(`m.status = $${idx++}`);  params.push(status); }
    if (plan_id) { where.push(`m.plan_id = $${idx++}`); params.push(plan_id); }

    const whereClause = 'WHERE ' + where.join(' AND ');

    const rows = await pool.query(
      `SELECT u.user_id, u.full_name, u.email, u.phone, u.is_active, u.created_at,
              m.membership_id, m.status AS membership_status, m.start_date, m.end_date,
              m.gym_id, g.name AS gym_name,
              mp.plan_name, mp.price
       FROM users u
       LEFT JOIN memberships m ON u.user_id = m.user_id AND m.status = 'active'
       LEFT JOIN membership_plans mp ON m.plan_id = mp.plan_id
       LEFT JOIN gyms g ON m.gym_id = g.gym_id
       ${whereClause}
       ORDER BY u.created_at DESC
       LIMIT ${parseInt(limit)} OFFSET ${parseInt(offset)}`,
      params
    );

    const countRes = await pool.query(
      `SELECT COUNT(*) AS total FROM users u
       LEFT JOIN memberships m ON u.user_id = m.user_id AND m.status = 'active'
       LEFT JOIN gyms g ON m.gym_id = g.gym_id
       ${whereClause}`,
      params
    );

    res.json({ success: true, data: rows.rows, total: parseInt(countRes.rows[0].total), page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/members/:id — admin: single member detail
const getMemberById = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.*, m.membership_id, m.status AS membership_status, m.start_date, m.end_date,
              m.sessions_used, m.gym_id, g.name AS gym_name,
              mp.plan_name, mp.price, mp.max_sessions
       FROM users u
       LEFT JOIN memberships m ON u.user_id = m.user_id AND m.status = 'active'
       LEFT JOIN membership_plans mp ON m.plan_id = mp.plan_id
       LEFT JOIN gyms g ON m.gym_id = g.gym_id
       WHERE u.user_id = $1 AND u.role = 'member'`,
      [req.params.id]
    );

    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Member not found' });

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PATCH /api/members/:id/toggle-status — admin: activate/deactivate
const toggleMemberStatus = async (req, res) => {
  try {
    const result = await pool.query('SELECT is_active FROM users WHERE user_id = $1 AND role = \'member\'', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Member not found' });

    const newStatus = !result.rows[0].is_active;
    await pool.query('UPDATE users SET is_active = $1 WHERE user_id = $2', [newStatus, req.params.id]);

    res.json({ success: true, message: `Member ${newStatus ? 'activated' : 'deactivated'}` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/members/:id/attendance — member's check-in history
const getMemberAttendance = async (req, res) => {
  try {
    const userId = req.user.role === 'member' ? req.user.user_id : req.params.id;
    const result = await pool.query(
      'SELECT * FROM attendance WHERE user_id = $1 ORDER BY check_in_time DESC LIMIT 50',
      [userId]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/checkin — IoT / QR / manual — optional training_focus (GymPulse muscle selection)
const checkIn = async (req, res) => {
  try {
    const { user_id, method = 'manual', training_focus, gym_id: bodyGymId } = req.body;
    const uid = user_id || req.user.user_id;

    const gymIds = await distinctActiveGymIds(uid);
    if (!gymIds.length) {
      return res.status(403).json({ success: false, message: 'No active membership' });
    }

    let requestGym = bodyGymId != null ? parseInt(bodyGymId, 10) : null;
    if (requestGym != null && Number.isNaN(requestGym)) requestGym = null;

    let gymId;
    if (requestGym != null) {
      if (!gymIds.includes(requestGym)) {
        return res.status(403).json({ success: false, message: 'No active membership at this gym' });
      }
      gymId = requestGym;
    } else if (gymIds.length === 1) {
      gymId = gymIds[0];
    } else {
      return res.status(400).json({
        success: false,
        message: 'gym_id is required when you belong to more than one gym',
      });
    }

    let notes = null;
    if (training_focus && typeof training_focus === 'string') {
      const focus = training_focus.trim().slice(0, 40);
      if (focus) notes = `focus:${focus}`;
    }

    const result = await pool.query(
      'INSERT INTO attendance (user_id, gym_id, method, notes) VALUES ($1, $2, $3, $4) RETURNING attendance_id',
      [uid, gymId, method, notes]
    );

    res.status(201).json({ success: true, message: 'Checked in successfully', attendance_id: result.rows[0].attendance_id });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/members/checkout
const checkOut = async (req, res) => {
  try {
    const uid = req.user.user_id;
    // PostgreSQL does not support ORDER BY + LIMIT in UPDATE directly; use a subquery
    await pool.query(
      `UPDATE attendance SET check_out_time = NOW()
       WHERE attendance_id = (
         SELECT attendance_id FROM attendance
         WHERE user_id = $1 AND check_out_time IS NULL
         ORDER BY check_in_time DESC
         LIMIT 1
       )`,
      [uid]
    );
    res.json({ success: true, message: 'Checked out successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getAllMembers, getMemberById, toggleMemberStatus, getMemberAttendance, checkIn, checkOut };
