const router = require('express').Router();
const c = require('../controllers/authController');
router.post('/register', require('../middleware/validationMiddleware').register, c.register);
router.post('/login', c.login);
router.get('/profile', require('../middleware/authMiddleware'), c.profile);
router.put('/profile', require('../middleware/authMiddleware'), c.updateProfile);
module.exports = router;
