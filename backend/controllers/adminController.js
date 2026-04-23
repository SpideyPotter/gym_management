const { pool } = require('../config/db');

// GET /api/admin/dashboard — key KPIs
const getDashboardStats = async (req, res) => {
  try {
    const members    = await pool.query("SELECT COUNT(*) AS total FROM users WHERE role = 'member' AND is_active = true");
    const activeMemb = await pool.query("SELECT COUNT(*) AS total FROM memberships WHERE status = 'active' AND end_date >= CURRENT_DATE");
    const revenue    = await pool.query("SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE status='completed' AND EXTRACT(MONTH FROM payment_date)=EXTRACT(MONTH FROM NOW()) AND EXTRACT(YEAR FROM payment_date)=EXTRACT(YEAR FROM NOW())");
    const todayCheck = await pool.query("SELECT COUNT(*) AS total FROM attendance WHERE DATE(check_in_time) = CURRENT_DATE");
    const classes    = await pool.query("SELECT COUNT(*) AS total FROM classes WHERE is_active=true AND schedule_time >= NOW()");
    const expiring   = await pool.query("SELECT COUNT(*) AS total FROM memberships WHERE status='active' AND end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '7 days'");

    const revenueChart = await pool.query(
      `SELECT TO_CHAR(payment_date, 'Mon') AS month, SUM(amount) AS revenue
       FROM payments WHERE status='completed' AND payment_date >= NOW() - INTERVAL '6 months'
       GROUP BY DATE_TRUNC('month', payment_date), TO_CHAR(payment_date, 'Mon')
       ORDER BY DATE_TRUNC('month', payment_date) ASC`
    );

    const planDist = await pool.query(
      `SELECT mp.plan_name, COUNT(*) AS count
       FROM memberships m JOIN membership_plans mp ON m.plan_id = mp.plan_id
       WHERE m.status = 'active' GROUP BY m.plan_id, mp.plan_name`
    );

    const recentMembers = await pool.query(
      `SELECT u.user_id, u.full_name, u.email, u.created_at, mp.plan_name
       FROM users u
       LEFT JOIN memberships m ON u.user_id = m.user_id AND m.status = 'active'
       LEFT JOIN membership_plans mp ON m.plan_id = mp.plan_id
       WHERE u.role = 'member' ORDER BY u.created_at DESC LIMIT 5`
    );

    res.json({
      success: true,
      data: {
        stats: {
          total_members:       parseInt(members.rows[0].total),
          active_memberships:  parseInt(activeMemb.rows[0].total),
          monthly_revenue:     parseFloat(revenue.rows[0].total),
          today_checkins:      parseInt(todayCheck.rows[0].total),
          upcoming_classes:    parseInt(classes.rows[0].total),
          expiring_soon:       parseInt(expiring.rows[0].total),
        },
        revenue_chart:    revenueChart.rows,
        plan_distribution: planDist.rows,
        recent_members:   recentMembers.rows,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/admin/staff — list all trainers/staff
const getStaff = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.user_id, u.full_name, u.email, u.phone, u.is_active,
              s.staff_id, s.specialization, s.certifications, s.salary, s.shift_timing, s.rating
       FROM staff s JOIN users u ON s.user_id = u.user_id
       ORDER BY u.full_name ASC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/admin/staff — add a trainer
const addStaff = async (req, res) => {
  const client = await pool.connect();
  try {
    const bcrypt = require('bcryptjs');
    const { full_name, email, phone, password, specialization, certifications, salary, shift_timing } = req.body;

    const password_hash = await bcrypt.hash(password || 'Trainer@123', 10);
    await client.query('BEGIN');

    const userRes = await client.query(
      "INSERT INTO users (full_name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, 'trainer') RETURNING user_id",
      [full_name, email, phone || null, password_hash]
    );
    const staffRes = await client.query(
      'INSERT INTO staff (user_id, specialization, certifications, salary, shift_timing) VALUES ($1, $2, $3, $4, $5) RETURNING staff_id',
      [userRes.rows[0].user_id, specialization || null, JSON.stringify(certifications || []), salary || null, shift_timing || null]
    );

    await client.query('COMMIT');
    res.status(201).json({ success: true, staff_id: staffRes.rows[0].staff_id, message: 'Staff added successfully' });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: e.message });
  } finally {
    client.release();
  }
};

// GET /api/admin/equipment — equipment list
const getEquipment = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM equipment ORDER BY category, name');
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/admin/equipment
const addEquipment = async (req, res) => {
  try {
    const { name, category, purchase_date, quantity, location_room } = req.body;
    const result = await pool.query(
      'INSERT INTO equipment (name, category, purchase_date, quantity, location_room) VALUES ($1, $2, $3, $4, $5) RETURNING equipment_id',
      [name, category || 'other', purchase_date || null, quantity || 1, location_room || null]
    );
    res.status(201).json({ success: true, equipment_id: result.rows[0].equipment_id, message: 'Equipment added' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PATCH /api/admin/equipment/:id/status — IoT or manual status update
const updateEquipmentStatus = async (req, res) => {
  try {
    const { status } = req.body;
    await pool.query('UPDATE equipment SET status = $1 WHERE equipment_id = $2', [status, req.params.id]);
    res.json({ success: true, message: 'Equipment status updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/admin/maintenance — log a maintenance request
const createMaintenanceRequest = async (req, res) => {
  try {
    const { equipment_id, issue_description, priority, assigned_to } = req.body;
    const reported_by = req.user.user_id;
    const result = await pool.query(
      'INSERT INTO maintenance_requests (equipment_id, reported_by, assigned_to, issue_description, priority) VALUES ($1, $2, $3, $4, $5) RETURNING request_id',
      [equipment_id, reported_by, assigned_to || null, issue_description, priority || 'medium']
    );
    await pool.query("UPDATE equipment SET status = 'maintenance' WHERE equipment_id = $1", [equipment_id]);
    res.status(201).json({ success: true, request_id: result.rows[0].request_id, message: 'Maintenance request created' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getDashboardStats, getStaff, addStaff, getEquipment, addEquipment, updateEquipmentStatus, createMaintenanceRequest };
