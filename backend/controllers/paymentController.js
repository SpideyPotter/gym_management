const { pool } = require('../config/db');

// POST /api/payments — record a payment
const createPayment = async (req, res) => {
  try {
    const { user_id, membership_id, amount, method, transaction_id } = req.body;

    const result = await pool.query(
      "INSERT INTO payments (user_id, membership_id, amount, method, status, transaction_id) VALUES ($1, $2, $3, $4, 'completed', $5) RETURNING payment_id",
      [user_id, membership_id, amount, method || 'cash', transaction_id || null]
    );

    res.status(201).json({ success: true, payment_id: result.rows[0].payment_id, message: 'Payment recorded' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/payments/my — member: my payment history
const getMyPayments = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT p.*, mp.plan_name FROM payments p
       JOIN memberships m ON p.membership_id = m.membership_id
       JOIN membership_plans mp ON m.plan_id = mp.plan_id
       WHERE p.user_id = $1 ORDER BY p.payment_date DESC`,
      [req.user.user_id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// GET /api/payments — admin: all payments with filters
const getAllPayments = async (req, res) => {
  try {
    const { status, method, from, to, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    let where = [];
    const params = [];
    let idx = 1;

    if (status) { where.push(`p.status = $${idx++}`);                   params.push(status); }
    if (method) { where.push(`p.method = $${idx++}`);                   params.push(method); }
    if (from)   { where.push(`DATE(p.payment_date) >= $${idx++}`);      params.push(from); }
    if (to)     { where.push(`DATE(p.payment_date) <= $${idx++}`);      params.push(to); }

    const whereClause = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const rows = await pool.query(
      `SELECT p.*, u.full_name, u.email, mp.plan_name
       FROM payments p
       JOIN users u ON p.user_id = u.user_id
       JOIN memberships m ON p.membership_id = m.membership_id
       JOIN membership_plans mp ON m.plan_id = mp.plan_id
       ${whereClause}
       ORDER BY p.payment_date DESC
       LIMIT ${parseInt(limit)} OFFSET ${parseInt(offset)}`,
      params
    );

    const totals = await pool.query(
      `SELECT COUNT(*) AS total, COALESCE(SUM(p.amount), 0) AS revenue
       FROM payments p ${whereClause}`,
      params
    );

    res.json({
      success: true,
      data: rows.rows,
      total: parseInt(totals.rows[0].total),
      revenue: parseFloat(totals.rows[0].revenue),
      page: parseInt(page),
      limit: parseInt(limit),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { createPayment, getMyPayments, getAllPayments };
