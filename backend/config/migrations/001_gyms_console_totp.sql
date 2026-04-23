-- Run against an existing gym_management database (before this feature):
--   psql -U postgres -d gym_management -f backend/config/migrations/001_gyms_console_totp.sql

-- ── Gyms & coaches ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS gyms (
  gym_id              SERIAL PRIMARY KEY,
  name                VARCHAR(150) NOT NULL,
  slug                VARCHAR(80) NOT NULL UNIQUE,
  address             TEXT,
  timezone            VARCHAR(64) NOT NULL DEFAULT 'UTC',
  console_secret_hash VARCHAR(255),
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS gym_coaches (
  gym_id   INT NOT NULL REFERENCES gyms(gym_id) ON DELETE CASCADE,
  staff_id INT NOT NULL REFERENCES staff(staff_id) ON DELETE CASCADE,
  since_date DATE DEFAULT CURRENT_DATE,
  PRIMARY KEY (gym_id, staff_id)
);

CREATE TABLE IF NOT EXISTS gym_headcount_log (
  log_id         BIGSERIAL PRIMARY KEY,
  gym_id         INT NOT NULL REFERENCES gyms(gym_id) ON DELETE CASCADE,
  headcount      INT NOT NULL,
  device_online  BOOLEAN NOT NULL DEFAULT TRUE,
  logged_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gym_presence (
  gym_id         INT PRIMARY KEY REFERENCES gyms(gym_id) ON DELETE CASCADE,
  live_count     INT NOT NULL DEFAULT 0,
  capacity       INT NOT NULL DEFAULT 60,
  device_online  BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO gyms (name, slug, address, timezone)
SELECT 'Iron Arena', 'iron-arena', 'Main location', 'UTC'
WHERE NOT EXISTS (SELECT 1 FROM gyms WHERE slug = 'iron-arena');

INSERT INTO gym_presence (gym_id, live_count, capacity, device_online)
SELECT g.gym_id, COALESCE(d.live_count, 0), COALESCE(d.capacity, 60), COALESCE(d.device_online, FALSE)
FROM gyms g
LEFT JOIN gym_device_state d ON d.id = 1
WHERE g.slug = 'iron-arena'
  AND NOT EXISTS (SELECT 1 FROM gym_presence p WHERE p.gym_id = g.gym_id);

-- ── Users: TOTP + optional "user" app account role ───────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret VARCHAR(128);
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('user','member','trainer','admin','super_admin'));

-- ── Memberships & attendance scoped to gym ──────────────────────
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS gym_id INT REFERENCES gyms(gym_id);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS gym_id INT REFERENCES gyms(gym_id);

UPDATE memberships m
SET gym_id = (SELECT gym_id FROM gyms WHERE slug = 'iron-arena' LIMIT 1)
WHERE m.gym_id IS NULL;

UPDATE attendance a
SET gym_id = (SELECT gym_id FROM gyms WHERE slug = 'iron-arena' LIMIT 1)
WHERE a.gym_id IS NULL;

ALTER TABLE attendance DROP CONSTRAINT IF EXISTS attendance_method_check;
ALTER TABLE attendance ADD CONSTRAINT attendance_method_check
  CHECK (method IN ('qr_code','rfid','facial','manual','totp_console'));
