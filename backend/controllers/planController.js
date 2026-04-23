const { pool } = require('../config/db');

// GET /api/plans — public: list active plans
const getPlans = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM membership_plans WHERE is_active = true ORDER BY price ASC'
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/plans — admin: create plan
const createPlan = async (req, res) => {
  try {
    const { plan_name, duration_months, price, features, max_sessions } = req.body;
    const result = await pool.query(
      'INSERT INTO membership_plans (plan_name, duration_months, price, features, max_sessions) VALUES ($1, $2, $3, $4, $5) RETURNING plan_id',
      [plan_name, duration_months, price, JSON.stringify(features || []), max_sessions || null]
    );
    res.status(201).json({ success: true, plan_id: result.rows[0].plan_id, message: 'Plan created' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PUT /api/plans/:id — admin: update plan
const updatePlan = async (req, res) => {
  try {
    const { plan_name, duration_months, price, features, max_sessions, is_active } = req.body;
    await pool.query(
      'UPDATE membership_plans SET plan_name=$1, duration_months=$2, price=$3, features=$4, max_sessions=$5, is_active=$6 WHERE plan_id=$7',
      [plan_name, duration_months, price, JSON.stringify(features || []), max_sessions || null, is_active ?? true, req.params.id]
    );
    res.json({ success: true, message: 'Plan updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/memberships/assign — admin: assign plan to member (optionally at a gym)
const assignMembership = async (req, res) => {
  try {
    const { user_id, plan_id, start_date, auto_renew = false, gym_id: bodyGymId } = req.body;

    const plan = await pool.query('SELECT * FROM membership_plans WHERE plan_id = $1 AND is_active = true', [plan_id]);
    if (!plan.rows.length) return res.status(404).json({ success: false, message: 'Plan not found' });

    let gymId = bodyGymId != null ? parseInt(bodyGymId, 10) : null;
    if (!gymId || Number.isNaN(gymId)) {
      const def = await pool.query('SELECT gym_id FROM gyms WHERE is_active = TRUE ORDER BY gym_id LIMIT 1');
      gymId = def.rows[0]?.gym_id;
    }
    if (!gymId) {
      return res.status(400).json({
        success: false,
        message: 'No gym configured — create a gym in admin or pass gym_id',
      });
    }
    const gymOk = await pool.query('SELECT 1 FROM gyms WHERE gym_id = $1 AND is_active = TRUE', [gymId]);
    if (!gymOk.rows.length) {
      return res.status(400).json({ success: false, message: 'Invalid gym_id' });
    }

    const start = new Date(start_date || new Date());
    const end = new Date(start);
    end.setMonth(end.getMonth() + plan.rows[0].duration_months);

    await pool.query(
      "UPDATE memberships SET status = 'cancelled' WHERE user_id = $1 AND status = 'active'",
      [user_id]
    );

    const result = await pool.query(
      'INSERT INTO memberships (user_id, plan_id, start_date, end_date, auto_renew, gym_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING membership_id',
      [user_id, plan_id, start.toISOString().split('T')[0], end.toISOString().split('T')[0], auto_renew, gymId]
    );

    res.status(201).json({ success: true, membership_id: result.rows[0].membership_id, message: 'Membership assigned' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/memberships/my — member: my membership
const getMyMembership = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT m.*, mp.plan_name, mp.features, mp.max_sessions, mp.price, g.name AS gym_name
       FROM memberships m
       JOIN membership_plans mp ON m.plan_id = mp.plan_id
       LEFT JOIN gyms g ON m.gym_id = g.gym_id
       WHERE m.user_id = $1 ORDER BY m.created_at DESC`,
      [req.user.user_id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PATCH /api/memberships/:id/cancel — member/admin: cancel membership
const cancelMembership = async (req, res) => {
  try {
    await pool.query(
      "UPDATE memberships SET status = 'cancelled' WHERE membership_id = $1",
      [req.params.id]
    );
    res.json({ success: true, message: 'Membership cancelled' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getPlans, createPlan, updatePlan, assignMembership, getMyMembership, cancelMembership };
