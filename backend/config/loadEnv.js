const path = require('path');
// Root .env (shared), then backend/.env overrides — one place for DB + PORT
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), override: true });
