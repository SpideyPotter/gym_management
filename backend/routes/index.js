const express = require('express');
const router = express.Router();
const { protect, authorizeRoles } = require('../middleware/auth');

const { register, login, getMe, updateProfile, changePassword } = require('../controllers/authController');
const { getAllMembers, getMemberById, toggleMemberStatus, getMemberAttendance, checkIn, checkOut } = require('../controllers/memberController');
const { getPlans, createPlan, updatePlan, assignMembership, getMyMembership, cancelMembership } = require('../controllers/planController');
const { getClasses, createClass, updateClass, deleteClass, bookClass, getMyBookings, cancelBooking } = require('../controllers/classController');
const { createPayment, getMyPayments, getAllPayments } = require('../controllers/paymentController');
const { getDashboardStats, getStaff, addStaff, getEquipment, addEquipment, updateEquipmentStatus, createMaintenanceRequest } = require('../controllers/adminController');
const { postDeviceCount, getGymStatus, getGymTraffic, getGymTrends } = require('../controllers/pulseController');
const { deviceAuth } = require('../middleware/deviceAuth');
const { totpStart, totpConfirm, totpDisable } = require('../controllers/totpController');
const gymAdmin = require('../controllers/gymAdminController');

// ── Auth ──────────────────────────────────────────────────────────
router.post('/auth/register', register);
router.post('/auth/login',    login);
router.get( '/auth/me',       protect, getMe);
router.put( '/auth/profile',  protect, updateProfile);
router.put( '/auth/password', protect, changePassword);
router.post('/auth/totp/start',   protect, totpStart);
router.post('/auth/totp/confirm', protect, totpConfirm);
router.post('/auth/totp/disable', protect, totpDisable);

router.get('/gyms', gymAdmin.listPublicGyms);

// ── Members (admin) ───────────────────────────────────────────────
router.get('/members',                   protect, authorizeRoles('admin','super_admin'), getAllMembers);
router.get('/members/:id',               protect, authorizeRoles('admin','super_admin'), getMemberById);
router.patch('/members/:id/toggle',      protect, authorizeRoles('admin','super_admin'), toggleMemberStatus);
router.get('/members/:id/attendance',    protect, authorizeRoles('admin','super_admin','trainer'), getMemberAttendance);

// ── Attendance / Check-in (IoT endpoint) ──────────────────────────
router.post('/checkin',  protect, checkIn);
router.post('/checkout', protect, checkOut);
router.get( '/attendance/my', protect, getMemberAttendance);

// ── GymPulse — live occupancy & trends ───────────────────────────
router.post('/gym/device/count', deviceAuth, postDeviceCount);
router.get( '/gym/status',   protect, getGymStatus);
router.get( '/gym/traffic',   protect, getGymTraffic);
router.get( '/gym/trends',    protect, getGymTrends);

// ── Membership Plans ──────────────────────────────────────────────
router.get( '/plans',     getPlans);
router.post('/plans',     protect, authorizeRoles('admin','super_admin'), createPlan);
router.put( '/plans/:id', protect, authorizeRoles('admin','super_admin'), updatePlan);

// ── Memberships ───────────────────────────────────────────────────
router.post(  '/memberships/assign',         protect, authorizeRoles('admin','super_admin'), assignMembership);
router.get(   '/memberships/my',             protect, getMyMembership);
router.patch( '/memberships/:id/cancel',     protect, cancelMembership);

// ── Classes ───────────────────────────────────────────────────────
router.get(   '/classes',      getClasses);
router.post(  '/classes',      protect, authorizeRoles('admin','super_admin','trainer'), createClass);
router.put(   '/classes/:id',  protect, authorizeRoles('admin','super_admin'), updateClass);
router.delete('/classes/:id',  protect, authorizeRoles('admin','super_admin'), deleteClass);

// ── Bookings ──────────────────────────────────────────────────────
router.post(  '/bookings',           protect, bookClass);
router.get(   '/bookings/my',        protect, getMyBookings);
router.patch( '/bookings/:id/cancel',protect, cancelBooking);

// ── Payments ──────────────────────────────────────────────────────
router.post('/payments',     protect, authorizeRoles('admin','super_admin'), createPayment);
router.get( '/payments/my',  protect, getMyPayments);
router.get( '/payments',     protect, authorizeRoles('admin','super_admin'), getAllPayments);

// ── Admin ─────────────────────────────────────────────────────────
router.get( '/admin/dashboard',             protect, authorizeRoles('admin','super_admin'), getDashboardStats);
router.get( '/admin/staff',                 protect, authorizeRoles('admin','super_admin'), getStaff);
router.post('/admin/staff',                 protect, authorizeRoles('admin','super_admin'), addStaff);
router.get( '/admin/equipment',             protect, authorizeRoles('admin','super_admin','trainer'), getEquipment);
router.post('/admin/equipment',             protect, authorizeRoles('admin','super_admin'), addEquipment);
router.patch('/admin/equipment/:id/status', protect, authorizeRoles('admin','super_admin'), updateEquipmentStatus);
router.post('/admin/maintenance',           protect, authorizeRoles('admin','super_admin','trainer'), createMaintenanceRequest);

router.get(   '/admin/gyms',                    protect, authorizeRoles('admin','super_admin'), gymAdmin.listGyms);
router.post(  '/admin/gyms',                    protect, authorizeRoles('admin','super_admin'), gymAdmin.createGym);
router.get(   '/admin/gyms/:id/coaches',       protect, authorizeRoles('admin','super_admin'), gymAdmin.listCoachesForGym);
router.post(  '/admin/gyms/:id/coaches',       protect, authorizeRoles('admin','super_admin'), gymAdmin.addCoachToGym);
router.delete('/admin/gyms/:id/coaches/:staffId', protect, authorizeRoles('admin','super_admin'), gymAdmin.removeCoachFromGym);
router.post(  '/admin/gyms/:id/console-key',   protect, authorizeRoles('admin','super_admin'), gymAdmin.provisionConsoleKey);

module.exports = router;
