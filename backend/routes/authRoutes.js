const router = require('express').Router();
const c = require('../controllers/authController');
const reset = require('../controllers/passwordResetController');
const rateLimit = require('../middleware/rateLimit');
const validation = require('../middleware/validationMiddleware');

router.post('/register', validation.register, c.register);
router.post('/register-admin', c.registerAdmin);
router.post('/login', c.login);
router.get('/profile', require('../middleware/authMiddleware'), c.profile);
router.put('/profile', require('../middleware/authMiddleware'), c.updateProfile);

// Password recovery endpoints are public, but independently rate limited.
router.post('/forgot-password', rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }), reset.requestOtp);
router.post('/forgot-password/resend', rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }), reset.resendOtp);
router.post('/forgot-password/verify', rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), reset.verifyOtp);
router.post('/forgot-password/reset', rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }), reset.resetPassword);

module.exports = router;
