/**
 * Optional shared secret for hardware (ESP32) posting live counts.
 * If DEVICE_SECRET is unset, the device route is open (dev only).
 */
const deviceAuth = (req, res, next) => {
  const expected = process.env.DEVICE_SECRET;
  if (!expected) return next();
  if (req.headers['x-device-secret'] === expected) return next();
  return res.status(401).json({ success: false, message: 'Invalid or missing x-device-secret' });
};

module.exports = { deviceAuth };
