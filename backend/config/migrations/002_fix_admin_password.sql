-- Fixes seed admin password: documented as Admin@123 but old bcrypt did not match.
-- Run: psql -U postgres -d gym_management -f backend/config/migrations/002_fix_admin_password.sql

UPDATE users
SET password_hash = '$2a$10$JE00xCNiXid3w92SbRzQgOkbyU4.FoSEtRjrRGYTXTPqBSomOIDqW'
WHERE email = 'admin@gym.com';
