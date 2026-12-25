const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { requireFinanceAuth } = require('../middleware/auth');
const { authRateLimiter } = require('../middleware/rateLimiter');

router.post('/register', authRateLimiter, authController.register);
router.post('/login', authRateLimiter, authController.login);
router.post('/logout', authController.logout);
router.post('/refresh', authController.refresh);
router.post('/forgot-password', authRateLimiter, authController.forgotPassword);
router.post('/reset-password', authRateLimiter, authController.resetPassword);
router.get('/me', requireFinanceAuth, authController.me);
router.put('/me', requireFinanceAuth, authController.updateProfile);

module.exports = router;
