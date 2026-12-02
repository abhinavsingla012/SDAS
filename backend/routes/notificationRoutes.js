import express from 'express';
import { getNotifications, readAllNotifications, readNotification } from '../controllers/notificationController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { notificationIdParamValidator } from '../validators/notificationValidators.js';

const router = express.Router();

router.use(protect);

router.get('/', getNotifications);
router.patch('/read-all', readAllNotifications);
router.patch('/:id/read', notificationIdParamValidator, validateRequest, readNotification);

export default router;
