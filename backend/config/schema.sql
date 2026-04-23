-- ============================================================
-- GYM MANAGEMENT SYSTEM — FULL DATABASE SCHEMA (PostgreSQL)
-- Run this file once to set up your entire database
-- ============================================================

-- ============================================================
-- 1. USERS (central table — members, admins, trainers all here)
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  user_id            SERIAL PRIMARY KEY,
  full_name          VARCHAR(100) NOT NULL,
  email              VARCHAR(150) NOT NULL UNIQUE,
  phone              VARCHAR(20),
  password_hash      VARCHAR(255) NOT NULL,
  role               VARCHAR(20)  NOT NULL DEFAULT 'member'
                       CHECK (role IN ('user','member','trainer','admin','super_admin')),
  totp_secret        VARCHAR(128),
  totp_enabled       BOOLEAN NOT NULL DEFAULT FALSE,
  profile_photo      VARCHAR(255),
  date_of_birth      DATE,
  gender             VARCHAR(10) CHECK (gender IN ('male','female','other')),
  address            TEXT,
  emergency_contact  VARCHAR(100),
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_email  ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_role   ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_active ON users (is_active);

-- auto-update updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 2. ADMINS (extends users for admin-specific data)
-- ============================================================
CREATE TABLE IF NOT EXISTS admins (
  admin_id    SERIAL PRIMARY KEY,
  user_id     INT NOT NULL UNIQUE,
  admin_level VARCHAR(20) NOT NULL DEFAULT 'manager'
                CHECK (admin_level IN ('manager','super_admin')),
  department  VARCHAR(100),
  permissions JSONB,
  hire_date   DATE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- ============================================================
-- 3. STAFF / TRAINERS
-- ============================================================
CREATE TABLE IF NOT EXISTS staff (
  staff_id       SERIAL PRIMARY KEY,
  user_id        INT NOT NULL UNIQUE,
  specialization VARCHAR(150),
  certifications JSONB,
  salary         NUMERIC(10,2),
  shift_timing   VARCHAR(100),
  rating         NUMERIC(3,2) DEFAULT 0.00,
  hire_date      DATE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- ============================================================
-- 3b. GYMS & COACH ↔ GYM (coach can work at many gyms; gym has many coaches)
-- ============================================================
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

CREATE INDEX IF NOT EXISTS idx_gyms_slug ON gyms (slug);

CREATE TABLE IF NOT EXISTS gym_coaches (
  gym_id   INT NOT NULL,
  staff_id INT NOT NULL,
  since_date DATE DEFAULT CURRENT_DATE,
  PRIMARY KEY (gym_id, staff_id),
  FOREIGN KEY (gym_id)   REFERENCES gyms(gym_id) ON DELETE CASCADE,
  FOREIGN KEY (staff_id) REFERENCES staff(staff_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_gym_coaches_staff ON gym_coaches (staff_id);

-- Raspberry Pi headcount history (optional analytics)
CREATE TABLE IF NOT EXISTS gym_headcount_log (
  log_id         BIGSERIAL PRIMARY KEY,
  gym_id         INT NOT NULL REFERENCES gyms(gym_id) ON DELETE CASCADE,
  headcount      INT NOT NULL,
  device_online  BOOLEAN NOT NULL DEFAULT TRUE,
  logged_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_headcount_log_gym_time ON gym_headcount_log (gym_id, logged_at DESC);

-- Live floor count per gym (console / Pi)
CREATE TABLE IF NOT EXISTS gym_presence (
  gym_id         INT PRIMARY KEY REFERENCES gyms(gym_id) ON DELETE CASCADE,
  live_count     INT NOT NULL DEFAULT 0,
  capacity       INT NOT NULL DEFAULT 60,
  device_online  BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 4. MEMBERSHIP PLANS (admin-managed)
-- ============================================================
CREATE TABLE IF NOT EXISTS membership_plans (
  plan_id         SERIAL PRIMARY KEY,
  plan_name       VARCHAR(100) NOT NULL,
  duration_months INT NOT NULL,
  price           NUMERIC(10,2) NOT NULL,
  features        JSONB,
  max_sessions    INT DEFAULT NULL,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_plans_active ON membership_plans (is_active);

CREATE OR REPLACE TRIGGER trg_plans_updated_at
  BEFORE UPDATE ON membership_plans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 5. MEMBERSHIPS (member ↔ plan assignment)
-- ============================================================
CREATE TABLE IF NOT EXISTS memberships (
  membership_id SERIAL PRIMARY KEY,
  user_id       INT NOT NULL,
  plan_id       INT NOT NULL,
  start_date    DATE NOT NULL,
  end_date      DATE NOT NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active','expired','cancelled','paused')),
  sessions_used INT NOT NULL DEFAULT 0,
  auto_renew    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  gym_id        INT,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES membership_plans(plan_id),
  FOREIGN KEY (gym_id) REFERENCES gyms(gym_id)
);

CREATE INDEX IF NOT EXISTS idx_memberships_user   ON memberships (user_id);
CREATE INDEX IF NOT EXISTS idx_memberships_gym   ON memberships (gym_id);
CREATE INDEX IF NOT EXISTS idx_memberships_status ON memberships (status);
CREATE INDEX IF NOT EXISTS idx_memberships_end    ON memberships (end_date);

CREATE OR REPLACE TRIGGER trg_memberships_updated_at
  BEFORE UPDATE ON memberships
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 6. CLASSES
-- ============================================================
CREATE TABLE IF NOT EXISTS classes (
  class_id         SERIAL PRIMARY KEY,
  class_name       VARCHAR(100) NOT NULL,
  trainer_id       INT NOT NULL,
  schedule_time    TIMESTAMPTZ NOT NULL,
  duration_mins    INT NOT NULL DEFAULT 60,
  max_capacity     INT NOT NULL DEFAULT 20,
  current_enrolled INT NOT NULL DEFAULT 0,
  room             VARCHAR(50),
  type             VARCHAR(20) DEFAULT 'other'
                     CHECK (type IN ('yoga','cardio','strength','zumba','crossfit','other')),
  description      TEXT,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trainer_id) REFERENCES staff(staff_id)
);

CREATE INDEX IF NOT EXISTS idx_classes_schedule ON classes (schedule_time);
CREATE INDEX IF NOT EXISTS idx_classes_trainer  ON classes (trainer_id);

-- ============================================================
-- 7. BOOKINGS
-- ============================================================
CREATE TABLE IF NOT EXISTS bookings (
  booking_id          SERIAL PRIMARY KEY,
  user_id             INT NOT NULL,
  class_id            INT NOT NULL,
  booked_at           TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  status              VARCHAR(20) NOT NULL DEFAULT 'confirmed'
                        CHECK (status IN ('confirmed','cancelled','waitlisted')),
  attended            BOOLEAN DEFAULT NULL,
  cancellation_reason TEXT,
  FOREIGN KEY (user_id)  REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (class_id) REFERENCES classes(class_id) ON DELETE CASCADE,
  UNIQUE (user_id, class_id)
);

CREATE INDEX IF NOT EXISTS idx_bookings_user  ON bookings (user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_class ON bookings (class_id);

-- ============================================================
-- 8. ATTENDANCE (check-in log — IoT / QR / manual)
-- ============================================================
CREATE TABLE IF NOT EXISTS attendance (
  attendance_id  SERIAL PRIMARY KEY,
  user_id        INT NOT NULL,
  check_in_time  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  check_out_time TIMESTAMPTZ,
  gym_id         INT,
  method         VARCHAR(24) NOT NULL DEFAULT 'manual'
                   CHECK (method IN ('qr_code','rfid','facial','manual','totp_console')),
  notes          TEXT,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (gym_id) REFERENCES gyms(gym_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_user    ON attendance (user_id);
CREATE INDEX IF NOT EXISTS idx_attendance_gym    ON attendance (gym_id);
CREATE INDEX IF NOT EXISTS idx_attendance_checkin ON attendance (check_in_time);

-- ============================================================
-- 9. PAYMENTS
-- ============================================================
CREATE TABLE IF NOT EXISTS payments (
  payment_id     SERIAL PRIMARY KEY,
  user_id        INT NOT NULL,
  membership_id  INT NOT NULL,
  amount         NUMERIC(10,2) NOT NULL,
  payment_date   TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  method         VARCHAR(20) NOT NULL DEFAULT 'cash'
                   CHECK (method IN ('cash','card','upi','net_banking','wallet')),
  status         VARCHAR(20) NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','completed','failed','refunded')),
  transaction_id VARCHAR(255) UNIQUE,
  invoice_url    VARCHAR(255),
  notes          TEXT,
  FOREIGN KEY (user_id)       REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (membership_id) REFERENCES memberships(membership_id)
);

CREATE INDEX IF NOT EXISTS idx_payments_user   ON payments (user_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status);
CREATE INDEX IF NOT EXISTS idx_payments_date   ON payments (payment_date);

-- ============================================================
-- 10. WORKOUT PLANS (trainer → member)
-- ============================================================
CREATE TABLE IF NOT EXISTS workout_plans (
  plan_id    SERIAL PRIMARY KEY,
  member_id  INT NOT NULL,
  trainer_id INT NOT NULL,
  plan_name  VARCHAR(150) NOT NULL,
  exercises  JSONB NOT NULL,
  goal       VARCHAR(255),
  start_date DATE,
  end_date   DATE,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (member_id)  REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (trainer_id) REFERENCES staff(staff_id)
);

CREATE INDEX IF NOT EXISTS idx_workout_member  ON workout_plans (member_id);
CREATE INDEX IF NOT EXISTS idx_workout_trainer ON workout_plans (trainer_id);

-- ============================================================
-- 11. EQUIPMENT
-- ============================================================
CREATE TABLE IF NOT EXISTS equipment (
  equipment_id  SERIAL PRIMARY KEY,
  name          VARCHAR(150) NOT NULL,
  category      VARCHAR(20) DEFAULT 'other'
                  CHECK (category IN ('cardio','strength','flexibility','free_weights','other')),
  purchase_date DATE,
  last_serviced DATE,
  status        VARCHAR(20) NOT NULL DEFAULT 'operational'
                  CHECK (status IN ('operational','in_use','faulty','maintenance','retired')),
  quantity      INT NOT NULL DEFAULT 1,
  location_room VARCHAR(100),
  created_at    TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_equipment_status ON equipment (status);

CREATE OR REPLACE TRIGGER trg_equipment_updated_at
  BEFORE UPDATE ON equipment
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 12. MAINTENANCE REQUESTS
-- ============================================================
CREATE TABLE IF NOT EXISTS maintenance_requests (
  request_id        SERIAL PRIMARY KEY,
  equipment_id      INT NOT NULL,
  reported_by       INT NOT NULL,
  assigned_to       INT,
  issue_description TEXT NOT NULL,
  priority          VARCHAR(10) NOT NULL DEFAULT 'medium'
                      CHECK (priority IN ('low','medium','high','critical')),
  status            VARCHAR(20) NOT NULL DEFAULT 'open'
                      CHECK (status IN ('open','in_progress','resolved','closed')),
  reported_at       TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  resolved_at       TIMESTAMPTZ,
  FOREIGN KEY (equipment_id) REFERENCES equipment(equipment_id),
  FOREIGN KEY (reported_by)  REFERENCES users(user_id),
  FOREIGN KEY (assigned_to)  REFERENCES staff(staff_id)
);

CREATE INDEX IF NOT EXISTS idx_maint_status   ON maintenance_requests (status);
CREATE INDEX IF NOT EXISTS idx_maint_priority ON maintenance_requests (priority);

-- ============================================================
-- 13. NOTIFICATIONS
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
  notif_id   SERIAL PRIMARY KEY,
  user_id    INT NOT NULL,
  type       VARCHAR(30) NOT NULL
               CHECK (type IN ('membership_expiry','payment_due','class_reminder',
                               'booking_confirmed','booking_cancelled','plan_assigned',
                               'announcement','maintenance')),
  title      VARCHAR(255) NOT NULL,
  message    TEXT NOT NULL,
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  channel    VARCHAR(10) NOT NULL DEFAULT 'in_app'
               CHECK (channel IN ('in_app','email','sms','push')),
  sent_at    TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications (user_id);
CREATE INDEX IF NOT EXISTS idx_notif_read ON notifications (is_read);
CREATE INDEX IF NOT EXISTS idx_notif_sent ON notifications (sent_at);

-- ============================================================
-- 14. FEEDBACK
-- ============================================================
CREATE TABLE IF NOT EXISTS feedback (
  feedback_id SERIAL PRIMARY KEY,
  user_id     INT NOT NULL,
  trainer_id  INT,
  class_id    INT,
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  created_at  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id)    REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (trainer_id) REFERENCES staff(staff_id),
  FOREIGN KEY (class_id)   REFERENCES classes(class_id)
);

CREATE INDEX IF NOT EXISTS idx_feedback_user    ON feedback (user_id);
CREATE INDEX IF NOT EXISTS idx_feedback_trainer ON feedback (trainer_id);

-- ============================================================
-- GYMPULSE — live occupancy (hardware + UI); singleton row id = 1
-- ============================================================
CREATE TABLE IF NOT EXISTS gym_device_state (
  id SMALLINT PRIMARY KEY DEFAULT 1 CONSTRAINT gym_device_single_row CHECK (id = 1),
  live_count INT NOT NULL DEFAULT 0,
  capacity INT NOT NULL DEFAULT 60,
  gym_name VARCHAR(120) DEFAULT 'Iron Arena',
  device_online BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO gym_device_state (id, live_count, capacity, gym_name)
VALUES (1, 0, 60, 'Iron Arena')
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- SEED DATA — default super admin + plans + equipment
-- ============================================================

-- Super admin user (password: Admin@123)
INSERT INTO users (full_name, email, phone, password_hash, role) VALUES
('Super Admin', 'admin@gym.com', '9999999999',
 '$2a$10$JE00xCNiXid3w92SbRzQgOkbyU4.FoSEtRjrRGYTXTPqBSomOIDqW',
 'super_admin')
ON CONFLICT (email) DO NOTHING;

INSERT INTO admins (user_id, admin_level, department, permissions, hire_date)
SELECT user_id, 'super_admin', 'Management',
       '{"members": true, "staff": true, "plans": true, "equipment": true, "reports": true}'::jsonb,
       CURRENT_DATE
FROM users WHERE email = 'admin@gym.com'
ON CONFLICT (user_id) DO NOTHING;

-- Default gym (memberships / attendance reference gym_id after migration)
INSERT INTO gyms (name, slug, address, timezone)
VALUES ('Iron Arena', 'iron-arena', 'Main location', 'UTC')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO gym_presence (gym_id, live_count, capacity, device_online)
SELECT g.gym_id, 0, 60, FALSE FROM gyms g WHERE g.slug = 'iron-arena'
  AND NOT EXISTS (SELECT 1 FROM gym_presence p WHERE p.gym_id = g.gym_id);

UPDATE memberships SET gym_id = (SELECT gym_id FROM gyms WHERE slug = 'iron-arena' LIMIT 1)
WHERE gym_id IS NULL AND EXISTS (SELECT 1 FROM gyms WHERE slug = 'iron-arena');

UPDATE attendance SET gym_id = (SELECT gym_id FROM gyms WHERE slug = 'iron-arena' LIMIT 1)
WHERE gym_id IS NULL AND EXISTS (SELECT 1 FROM gyms WHERE slug = 'iron-arena');

-- Membership plans
INSERT INTO membership_plans (plan_name, duration_months, price, features, max_sessions) VALUES
('Basic Monthly',    1,   999.00, '["Gym access", "Locker room", "2 group classes/month"]'::jsonb, 2),
('Standard Monthly', 1,  1499.00, '["Gym access", "Locker room", "Unlimited group classes", "1 trainer session/month"]'::jsonb, NULL),
('Premium Monthly',  1,  2499.00, '["Gym access", "Locker room", "Unlimited group classes", "4 trainer sessions/month", "Diet consultation"]'::jsonb, NULL),
('Basic Quarterly',  3,  2699.00, '["Gym access", "Locker room", "2 group classes/month"]'::jsonb, 6),
('Standard Annual',  12, 11999.00,'["Gym access", "Locker room", "Unlimited group classes", "Unlimited trainer sessions", "Diet consultation", "Body analysis"]'::jsonb, NULL);

-- Equipment
INSERT INTO equipment (name, category, quantity, location_room, status) VALUES
('Treadmill',             'cardio',        8, 'Cardio Zone',  'operational'),
('Stationary Bike',       'cardio',        6, 'Cardio Zone',  'operational'),
('Elliptical Trainer',    'cardio',        4, 'Cardio Zone',  'operational'),
('Dumbbell Set (5-50kg)', 'free_weights',  2, 'Free Weights', 'operational'),
('Barbell + Plates',      'strength',      6, 'Weight Room',  'operational'),
('Bench Press',           'strength',      4, 'Weight Room',  'operational'),
('Lat Pulldown',          'strength',      3, 'Weight Room',  'operational'),
('Yoga Mats',             'flexibility',  20, 'Studio',       'operational'),
('Resistance Bands',      'flexibility',  15, 'Studio',       'operational'),
('Rowing Machine',        'cardio',        2, 'Cardio Zone',  'operational');

SELECT '✅ Gym Management PostgreSQL database setup complete!' AS status;
