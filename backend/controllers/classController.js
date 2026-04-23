const { pool } = require('../config/db');

// GET /api/classes — public: upcoming classes
const getClasses = async (req, res) => {
  try {
    const { type, trainer_id, date } = req.query;
    let where = ['c.is_active = true', 'c.schedule_time >= NOW()'];
    const params = [];
    let idx = 1;

    if (type)       { where.push(`c.type = $${idx++}`);                  params.push(type); }
    if (trainer_id) { where.push(`c.trainer_id = $${idx++}`);            params.push(trainer_id); }
    if (date)       { where.push(`DATE(c.schedule_time) = $${idx++}`);   params.push(date); }

    const result = await pool.query(
      `SELECT c.*, u.full_name AS trainer_name, s.specialization
       FROM classes c
       JOIN staff s ON c.trainer_id = s.staff_id
       JOIN users u ON s.user_id = u.user_id
       WHERE ${where.join(' AND ')}
       ORDER BY c.schedule_time ASC`,
      params
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/classes — admin/trainer: create class
const createClass = async (req, res) => {
  try {
    const { class_name, trainer_id, schedule_time, duration_mins, max_capacity, room, type, description } = req.body;
    const result = await pool.query(
      'INSERT INTO classes (class_name, trainer_id, schedule_time, duration_mins, max_capacity, room, type, description) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING class_id',
      [class_name, trainer_id, schedule_time, duration_mins || 60, max_capacity || 20, room || null, type || 'other', description || null]
    );
    res.status(201).json({ success: true, class_id: result.rows[0].class_id, message: 'Class created' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PUT /api/classes/:id — admin: update class
const updateClass = async (req, res) => {
  try {
    const { class_name, trainer_id, schedule_time, duration_mins, max_capacity, room, type, description, is_active } = req.body;
    await pool.query(
      'UPDATE classes SET class_name=$1, trainer_id=$2, schedule_time=$3, duration_mins=$4, max_capacity=$5, room=$6, type=$7, description=$8, is_active=$9 WHERE class_id=$10',
      [class_name, trainer_id, schedule_time, duration_mins, max_capacity, room, type, description, is_active ?? true, req.params.id]
    );
    res.json({ success: true, message: 'Class updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// DELETE /api/classes/:id
const deleteClass = async (req, res) => {
  try {
    await pool.query('UPDATE classes SET is_active = false WHERE class_id = $1', [req.params.id]);
    res.json({ success: true, message: 'Class cancelled' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/bookings — member: book a class
const bookClass = async (req, res) => {
  const client = await pool.connect();
  try {
    const { class_id } = req.body;
    const user_id = req.user.user_id;

    const active = await pool.query(
      "SELECT membership_id FROM memberships WHERE user_id = $1 AND status = 'active' AND end_date >= CURRENT_DATE",
      [user_id]
    );
    if (!active.rows.length) {
      return res.status(403).json({ success: false, message: 'No active membership to book a class' });
    }

    const cls = await pool.query(
      'SELECT class_id, max_capacity, current_enrolled, schedule_time FROM classes WHERE class_id = $1 AND is_active = true',
      [class_id]
    );
    if (!cls.rows.length) return res.status(404).json({ success: false, message: 'Class not found' });
    if (cls.rows[0].current_enrolled >= cls.rows[0].max_capacity) {
      return res.status(409).json({ success: false, message: 'Class is full. You can join the waitlist.' });
    }

    const existing = await pool.query(
      "SELECT booking_id FROM bookings WHERE user_id = $1 AND class_id = $2 AND status != 'cancelled'",
      [user_id, class_id]
    );
    if (existing.rows.length) return res.status(409).json({ success: false, message: 'Already booked this class' });

    await client.query('BEGIN');
    const result = await client.query(
      'INSERT INTO bookings (user_id, class_id) VALUES ($1, $2) RETURNING booking_id',
      [user_id, class_id]
    );
    await client.query('UPDATE classes SET current_enrolled = current_enrolled + 1 WHERE class_id = $1', [class_id]);
    await client.query('COMMIT');

    res.status(201).json({ success: true, booking_id: result.rows[0].booking_id, message: 'Class booked successfully' });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: 'Server error' });
  } finally {
    client.release();
  }
};

// GET /api/bookings/my — member: my bookings
const getMyBookings = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT b.*, c.class_name, c.schedule_time, c.duration_mins, c.room, c.type,
              u.full_name AS trainer_name
       FROM bookings b
       JOIN classes c ON b.class_id = c.class_id
       JOIN staff s ON c.trainer_id = s.staff_id
       JOIN users u ON s.user_id = u.user_id
       WHERE b.user_id = $1
       ORDER BY c.schedule_time DESC`,
      [req.user.user_id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// PATCH /api/bookings/:id/cancel — member: cancel booking
const cancelBooking = async (req, res) => {
  const client = await pool.connect();
  try {
    const { reason } = req.body;
    const booking = await pool.query(
      'SELECT * FROM bookings WHERE booking_id = $1 AND user_id = $2',
      [req.params.id, req.user.user_id]
    );
    if (!booking.rows.length) return res.status(404).json({ success: false, message: 'Booking not found' });

    await client.query('BEGIN');
    await client.query(
      "UPDATE bookings SET status = 'cancelled', cancellation_reason = $1 WHERE booking_id = $2",
      [reason || null, req.params.id]
    );
    await client.query('UPDATE classes SET current_enrolled = current_enrolled - 1 WHERE class_id = $1', [booking.rows[0].class_id]);
    await client.query('COMMIT');

    res.json({ success: true, message: 'Booking cancelled' });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, message: 'Server error' });
  } finally {
    client.release();
  }
};

module.exports = { getClasses, createClass, updateClass, deleteClass, bookClass, getMyBookings, cancelBooking };
