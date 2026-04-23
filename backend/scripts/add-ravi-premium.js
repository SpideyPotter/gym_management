/**
 * One-off: ensure ravi@gmail.com exists (member) and has active Premium Monthly.
 * If user did not exist: password = Ravi@Gym2026
 * Run: cd backend && node scripts/add-ravi-premium.js
 */
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

const EMAIL = 'ravi@gmail.com';
const PLAIN_PW = 'Ravi@Gym2026';

(async () => {
  const c = await pool.connect();
  try {
    const plan = await c.query("SELECT plan_id, duration_months FROM membership_plans WHERE plan_name = 'Premium Monthly' AND is_active = true LIMIT 1");
    if (!plan.rows.length) {
      console.error("Plan 'Premium Monthly' not found.");
      process.exit(1);
    }
    const { plan_id, duration_months } = plan.rows[0];

    const existing = await c.query('SELECT user_id FROM users WHERE email = $1', [EMAIL]);
    let userId;
    if (existing.rows.length) {
      userId = existing.rows[0].user_id;
      console.log('User already exists, user_id=', userId);
    } else {
      const hash = await bcrypt.hash(PLAIN_PW, 10);
      const ins = await c.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role)
         VALUES ($1, $2, $3, $4, 'member') RETURNING user_id`,
        ['Ravi', EMAIL, '9990000000', hash]
      );
      userId = ins.rows[0].user_id;
      console.log('Created user, user_id=', userId, '(password:', PLAIN_PW + ')');
    }

    await c.query("UPDATE memberships SET status = 'cancelled' WHERE user_id = $1 AND status = 'active'", [userId]);

    const end = await c.query(
      `INSERT INTO memberships (user_id, plan_id, start_date, end_date, status, sessions_used, auto_renew)
       VALUES (
         $1, $2,
         CURRENT_DATE,
         (CURRENT_DATE + ($3::int * INTERVAL '1 month'))::date,
         'active',
         0,
         false
       )
       RETURNING membership_id, start_date, end_date`,
      [userId, plan_id, duration_months]
    );
    const row = end.rows[0];
    console.log('Assigned Premium Monthly. membership_id=', row.membership_id, 'valid', row.start_date, '—', row.end_date);
  } catch (e) {
    console.error(e);
    process.exit(1);
  } finally {
    c.release();
    await pool.end();
  }
})();
