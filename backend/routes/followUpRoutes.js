import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { listFollowUps } from '../services/followUpService.js';
import { sendSuccess } from '../utils/response.js';
import { listFollowUpsValidator } from '../validators/interventionValidators.js';

const router = express.Router();

router.get('/', protect, listFollowUpsValidator, validateRequest, async (req, res) => {
  const data = await listFollowUps(req.user, req.query);
  return sendSuccess(req, res, { data });
});

export default router;
