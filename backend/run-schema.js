/**
 * run-schema.js
 * Reads .env credentials and applies schema.sql to PostgreSQL
 */
require('./config/loadEnv');
const { Pool } = require('pg');
const path = require('path');
const fs = require('fs');

const pool = new Pool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT || '5432'),
  user:     process.env.DB_USER     || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'gym_management',
});

const schemaPath = path.resolve(__dirname, 'config/schema.sql');
const sql = fs.readFileSync(schemaPath, 'utf8');

(async () => {
  try {
    await pool.query(sql);
    console.log('✅ Schema applied successfully! All tables created.');
  } catch (err) {
    console.error('❌ Schema error:', err.message);
  } finally {
    await pool.end();
  }
})();
