const express = require('express');
const router = express.Router();
const { consoleAuth } = require('../middleware/consoleAuth');
const {
  consoleLookup,
  consoleCheckIn,
  consoleHeadcount,
  consolePulse,
  listFocusOptions,
} = require('../controllers/consoleController');

/**
 * Raspberry Pi / gym kiosk — NOT under /api.
 * Base URL: /gym-console  (e.g. POST /gym-console/checkin)
 * Auth: X-Gym-Id + X-Console-Secret (see admin provision-console-key)
 */
router.get('/pulse', consoleAuth, consolePulse);
router.get('/focus-options', consoleAuth, listFocusOptions);
router.post('/lookup', consoleAuth, consoleLookup);
router.post('/checkin', consoleAuth, consoleCheckIn);
router.post('/headcount', consoleAuth, consoleHeadcount);

module.exports = router;
