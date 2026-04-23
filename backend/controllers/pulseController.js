const { pool } = require('../config/db');

let ensured = false;

async function ensurePulseTables() {
  if (ensured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS gym_device_state (
      id SMALLINT PRIMARY KEY DEFAULT 1 CONSTRAINT gym_device_single_row CHECK (id = 1),
      live_count INT NOT NULL DEFAULT 0,
      capacity INT NOT NULL DEFAULT 60,
      gym_name VARCHAR(120) DEFAULT 'Iron Arena',
      device_online BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    INSERT INTO gym_device_state (id, live_count, capacity, gym_name)
    VALUES (1, 0, 60, 'Iron Arena')
    ON CONFLICT (id) DO NOTHING;
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS gyms (
      gym_id SERIAL PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      slug VARCHAR(80) NOT NULL UNIQUE,
      address TEXT,
      timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
      console_secret_hash VARCHAR(255),
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS gym_presence (
      gym_id INT PRIMARY KEY REFERENCES gyms(gym_id) ON DELETE CASCADE,
      live_count INT NOT NULL DEFAULT 0,
      capacity INT NOT NULL DEFAULT 60,
      device_online BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS gym_headcount_log (
      log_id BIGSERIAL PRIMARY KEY,
      gym_id INT NOT NULL REFERENCES gyms(gym_id) ON DELETE CASCADE,
      headcount INT NOT NULL,
      device_online BOOLEAN NOT NULL DEFAULT TRUE,
      logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    INSERT INTO gyms (name, slug) SELECT 'Iron Arena', 'iron-arena'
    WHERE NOT EXISTS (SELECT 1 FROM gyms LIMIT 1);
  `);
  await pool.query(`
    INSERT INTO gym_presence (gym_id, live_count, capacity, device_online)
    SELECT g.gym_id, 0, 60, FALSE FROM gyms g
    WHERE NOT EXISTS (SELECT 1 FROM gym_presence p WHERE p.gym_id = g.gym_id);
  `);
  ensured = true;
}

async function resolveGymIdFromQuery(req) {
  const q = parseInt(req.query.gym_id, 10);
  if (!Number.isNaN(q) && q > 0) return q;
  const { rows } = await pool.query('SELECT MIN(gym_id)::int AS id FROM gyms WHERE is_active = TRUE');
  return rows[0]?.id || 1;
}

/** Match attendance rows to a logical gym (null gym_id → default gym). */
function sqlAttendanceGymMatch(alias = 'attendance') {
  return `COALESCE(${alias}.gym_id, (SELECT MIN(gym_id) FROM gyms WHERE is_active = TRUE))`;
}

async function ensureGymPresenceRow(gymId) {
  await pool.query(
    `INSERT INTO gym_presence (gym_id, live_count, capacity, device_online)
     SELECT $1, 0, 60, FALSE
     WHERE EXISTS (SELECT 1 FROM gyms g WHERE g.gym_id = $1)
     ON CONFLICT (gym_id) DO NOTHING`,
    [gymId]
  );
}

function parseFocus(notes) {
  if (!notes || typeof notes !== 'string') return null;
  const m = notes.match(/^focus:(.+)$/i);
  return m ? m[1].trim() : null;
}

/** POST /api/gym/device/count — ESP32 / Raspberry Pi (optional X-Gym-Id for per-gym row) */
const postDeviceCount = async (req, res) => {
  try {
    await ensurePulseTables();
    const count = parseInt(req.body.count, 10);
    const online = req.body.online !== false;
    if (Number.isNaN(count) || count < 0) {
      return res.status(400).json({ success: false, message: 'Invalid count' });
    }

    const headerGym = parseInt(req.headers['x-gym-id'] || req.body.gym_id, 10);
    if (!Number.isNaN(headerGym) && headerGym > 0) {
      await ensureGymPresenceRow(headerGym);
      await pool.query(
        `INSERT INTO gym_presence (gym_id, live_count, device_online, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (gym_id) DO UPDATE SET
           live_count = EXCLUDED.live_count,
           device_online = EXCLUDED.device_online,
           updated_at = NOW()`,
        [headerGym, count, online]
      );
      return res.json({ success: true, message: 'Count updated', gym_id: headerGym });
    }

    await pool.query(
      `UPDATE gym_device_state
       SET live_count = $1, device_online = $2, updated_at = NOW()
       WHERE id = 1`,
      [count, online]
    );
    res.json({ success: true, message: 'Count updated' });
  } catch (err) {
    console.error('postDeviceCount:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/** Reusable status payload (JWT /api/gym/status and /gym-console/pulse). */
async function fetchGymStatusPayload(gymId) {
  await ensurePulseTables();
  await ensureGymPresenceRow(gymId);

  const state = await pool.query(
    `SELECT gp.live_count, gp.capacity, gp.device_online, gp.updated_at, g.name AS gym_name
     FROM gym_presence gp
     JOIN gyms g ON g.gym_id = gp.gym_id
     WHERE gp.gym_id = $1`,
    [gymId]
  );
  let row = state.rows[0];
  if (!row) {
    const legacy = await pool.query(
      `SELECT live_count, capacity, gym_name, device_online, updated_at FROM gym_device_state WHERE id = 1`
    );
    row = legacy.rows[0] || { live_count: 0, capacity: 60, gym_name: 'Iron Arena', device_online: false };
  }

  const gymMatch = sqlAttendanceGymMatch();
  const openRows = await pool.query(
    `SELECT COUNT(*)::int AS c FROM attendance
     WHERE check_out_time IS NULL AND ${gymMatch} = $1`,
    [gymId]
  );
  const derived = openRows.rows[0].c;

  let live = row.live_count;
  const updatedAt = row.updated_at ? new Date(row.updated_at) : null;
  const staleMin = updatedAt ? (Date.now() - updatedAt.getTime()) / 60000 : 999;
  if (!row.device_online || staleMin > 5) {
    live = Math.max(live, derived);
  } else {
    live = Math.max(live, derived);
  }

  const muscleRows = await pool.query(
    `SELECT notes FROM attendance
     WHERE check_out_time IS NULL AND notes IS NOT NULL AND notes LIKE 'focus:%'
       AND ${gymMatch} = $1`,
    [gymId]
  );
  const muscles = {};
  ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'].forEach((l) => {
    muscles[l] = 0;
  });
  muscleRows.rows.forEach((r) => {
    const f = parseFocus(r.notes);
    if (f && muscles[f] !== undefined) muscles[f] += 1;
  });

  const prevHour = await pool.query(
    `SELECT COUNT(*)::int AS c FROM attendance
     WHERE check_in_time >= NOW() - INTERVAL '2 hours'
       AND check_in_time < NOW() - INTERVAL '1 hour'
       AND ${gymMatch} = $1`,
    [gymId]
  );
  const thisHour = await pool.query(
    `SELECT COUNT(*)::int AS c FROM attendance
     WHERE check_in_time >= NOW() - INTERVAL '1 hour'
       AND ${gymMatch} = $1`,
    [gymId]
  );
  const deltaHour = thisHour.rows[0].c - prevHour.rows[0].c;

  const cap = row.capacity || 60;
  const capacityPct = cap > 0 ? Math.min(100, Math.round((live / cap) * 100)) : 0;

  return {
    live_count: live,
    capacity: cap,
    capacity_pct: capacityPct,
    gym_id: gymId,
    gym_name: row.gym_name,
    device_online: row.device_online,
    updated_at: row.updated_at,
    muscle_counts: muscles,
    delta_vs_prev_hour: deltaHour,
  };
}

/** GET /api/gym/status — live occupancy + muscle mix (?gym_id=) */
const getGymStatus = async (req, res) => {
  try {
    const gymId = await resolveGymIdFromQuery(req);
    const data = await fetchGymStatusPayload(gymId);
    res.json({ success: true, data });
  } catch (err) {
    console.error('getGymStatus:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/** Reusable traffic payload (same logic as GET /api/gym/traffic). */
async function fetchGymTrafficPayload(gymId) {
  await ensurePulseTables();
  await ensureGymPresenceRow(gymId);
  const capRow = await pool.query(`SELECT capacity FROM gym_presence WHERE gym_id = $1`, [gymId]);
  let capacity = capRow.rows[0]?.capacity;
  if (capacity == null) {
    const leg = await pool.query(`SELECT capacity FROM gym_device_state WHERE id = 1`);
    capacity = leg.rows[0]?.capacity || 60;
  }

  const gm = sqlAttendanceGymMatch();
  const todayBuckets = await pool.query(
    `SELECT EXTRACT(HOUR FROM check_in_time)::int AS hr, COUNT(*)::int AS c
     FROM attendance
     WHERE DATE(check_in_time) = CURRENT_DATE AND ${gm} = $1
     GROUP BY 1 ORDER BY 1`,
    [gymId]
  );
  const hourlyToday = Array(24).fill(0);
  todayBuckets.rows.forEach(({ hr, c }) => {
    if (hr >= 0 && hr < 24) hourlyToday[hr] = c;
  });

  const dow = new Date().getDay();
  const hist = await pool.query(
    `SELECT EXTRACT(HOUR FROM check_in_time)::int AS hr,
            COUNT(*)::float / NULLIF(COUNT(DISTINCT DATE(check_in_time)), 0) AS avg_c
     FROM attendance
     WHERE check_in_time >= NOW() - INTERVAL '28 days'
       AND EXTRACT(DOW FROM check_in_time) = $1
       AND ${gm} = $2
     GROUP BY 1`,
    [dow, gymId]
  );
  const avgByHour = {};
  hist.rows.forEach(({ hr, avg_c }) => {
    avgByHour[hr] = Math.round(Number(avg_c) || 0);
  });

  const currentHour = new Date().getHours();
  const hourlyDisplay = hourlyToday.map((actual, h) => {
    if (h < currentHour) return actual;
    if (h === currentHour) return Math.max(actual, hourlyToday[h]);
    const histVal = avgByHour[h] ?? Math.round(capacity * 0.25);
    return histVal;
  });

  const peakHours = hourlyDisplay
    .map((v, h) => ({ h, v }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 3)
    .map((x) => x.h);

  return {
    gym_id: gymId,
    hourly_today: hourlyDisplay,
    raw_checkins_by_hour: hourlyToday,
    current_hour: currentHour,
    capacity,
    peak_hours: peakHours,
  };
}

/** Hourly traffic + simple forecast from historical averages */
const getGymTraffic = async (req, res) => {
  try {
    const gymId = await resolveGymIdFromQuery(req);
    const data = await fetchGymTrafficPayload(gymId);
    res.json({ success: true, data });
  } catch (err) {
    console.error('getGymTraffic:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/** Trends — weekly patterns */
const getGymTrends = async (req, res) => {
  try {
    await ensurePulseTables();
    const uid = req.user.user_id;
    const gymId = await resolveGymIdFromQuery(req);
    const gm = sqlAttendanceGymMatch();

    const dayBars = await pool.query(
      `SELECT EXTRACT(ISODOW FROM check_in_time)::int AS dow, COUNT(*)::int AS v
       FROM attendance
       WHERE check_in_time >= DATE_TRUNC('week', CURRENT_DATE)
         AND check_in_time < DATE_TRUNC('week', CURRENT_DATE) + INTERVAL '7 days'
         AND ${gm} = $1
       GROUP BY 1 ORDER BY 1`,
      [gymId]
    );
    const order = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const busiest_days = order.map((label, idx) => ({ label, value: 0 }));
    dayBars.rows.forEach((r) => {
      const i = r.dow - 1;
      if (i >= 0 && i < 7) busiest_days[i].value = r.v;
    });

    const muscleWeek = await pool.query(
      `SELECT TRIM(SUBSTRING(notes FROM 7)) AS muscle, COUNT(*)::int AS c
       FROM attendance
       WHERE check_in_time >= CURRENT_DATE - INTERVAL '7 days'
         AND notes LIKE 'focus:%'
         AND ${gm} = $1
       GROUP BY 1 ORDER BY 2 DESC`,
      [gymId]
    );

    const memberSessions = await pool.query(
      `SELECT check_in_time, check_out_time FROM attendance
       WHERE user_id = $1 AND check_in_time >= CURRENT_DATE - INTERVAL '60 days'
       ORDER BY check_in_time DESC`,
      [uid]
    );
    let totalMin = 0;
    let sessionsWithOut = 0;
    memberSessions.rows.forEach((row) => {
      if (row.check_out_time) {
        totalMin += (new Date(row.check_out_time) - new Date(row.check_in_time)) / 60000;
        sessionsWithOut += 1;
      }
    });
    const avgSessionMin = sessionsWithOut ? Math.round(totalMin / sessionsWithOut) : 58;

    const focusFreq = await pool.query(
      `SELECT TRIM(SUBSTRING(notes FROM 7)) AS muscle, COUNT(*)::int AS c
       FROM attendance
       WHERE user_id = $1 AND notes LIKE 'focus:%'
       GROUP BY 1 ORDER BY 2 DESC LIMIT 1`,
      [uid]
    );
    const favMuscle = focusFreq.rows[0]?.muscle || '—';

    const weekStart = await pool.query(
      `SELECT COUNT(*)::int AS c FROM attendance
       WHERE user_id = $1 AND check_in_time >= DATE_TRUNC('week', CURRENT_DATE)`,
      [uid]
    );

    const monthCount = await pool.query(
      `SELECT COUNT(*)::int AS c FROM attendance
       WHERE user_id = $1
         AND check_in_time >= DATE_TRUNC('month', CURRENT_DATE)`,
      [uid]
    );

    const memberTotal = await pool.query(`SELECT COUNT(*)::int AS c FROM users WHERE role = 'member'`);
    const activeApprox = await pool.query(
      `SELECT COUNT(DISTINCT user_id)::int AS c FROM attendance
       WHERE check_in_time >= CURRENT_DATE - INTERVAL '7 days'`
    );

    res.json({
      success: true,
      data: {
        gym_id: gymId,
        busiest_days,
        muscle_week: muscleWeek.rows,
        member: {
          avg_session_min: avgSessionMin,
          fav_muscle: favMuscle,
          sessions_this_week: weekStart.rows[0].c,
          checkins_this_month: monthCount.rows[0].c,
          member_count: memberTotal.rows[0].c,
          active_visitors_approx: activeApprox.rows[0].c,
        },
      },
    });
  } catch (err) {
    console.error('getGymTrends:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = {
  ensurePulseTables,
  postDeviceCount,
  getGymStatus,
  getGymTraffic,
  getGymTrends,
  fetchGymStatusPayload,
  fetchGymTrafficPayload,
};
