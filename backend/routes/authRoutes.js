import express from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { legacyLogin, login, logout, refresh } from '../controllers/authController.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { loginValidator } from '../validators/authValidators.js';
import { appConfig } from '../config/appConfig.js';

const loginRateLimiter = rateLimit({
  windowMs: appConfig.authRateLimitWindowMs,
  max: appConfig.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => ipKeyGenerator((appConfig.clientIpHeader && req.get(appConfig.clientIpHeader)) || req.ip),
  message: {
    status: 'error',
    error: 'Too many login attempts. Please try again later.',
  },
});

const router = express.Router();

router.post('/login', loginRateLimiter, loginValidator, validateRequest, login);
router.post('/refresh', refresh);
router.post('/logout', logout);

export const legacyAuthRoutes = express.Router();

legacyAuthRoutes.post('/login', loginRateLimiter, loginValidator, validateRequest, legacyLogin);

export default router;
