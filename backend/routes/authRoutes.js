import express from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { login, logout, refresh, updatePassword } from '../controllers/authController.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { protect } from '../middleware/authMiddleware.js';
import { loginValidator, passwordValidator } from '../validators/authValidators.js';
import { appConfig } from '../config/appConfig.js';

const authRateLimiter = (error) => rateLimit({
  windowMs: appConfig.authRateLimitWindowMs,
  max: appConfig.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => ipKeyGenerator((appConfig.clientIpHeader && req.get(appConfig.clientIpHeader)) || req.ip),
  message: {
    status: 'error',
    error,
  },
});

const loginRateLimiter = authRateLimiter('Too many login attempts. Please try again later.');
const passwordRateLimiter = authRateLimiter('Too many password change attempts. Please try again later.');

const router = express.Router();

router.post('/login', loginRateLimiter, loginValidator, validateRequest, login);
router.post('/password', protect, passwordRateLimiter, passwordValidator, validateRequest, updatePassword);
router.post('/refresh', refresh);
router.post('/logout', logout);

export default router;
