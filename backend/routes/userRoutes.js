import express from 'express';
import { addStaff, applyPlan, assignStudent, assignStudents, getPlan, getStaff } from '../controllers/userController.js';
import { protect, restrictTo } from '../middleware/authMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  assignmentPlanValidator,
  assignStudentValidator,
  bulkAssignValidator,
  createStaffValidator,
} from '../validators/userValidators.js';

const router = express.Router();

router.use(protect);
router.use(restrictTo('admin'));

router.get('/staff', getStaff);
router.post('/', createStaffValidator, validateRequest, addStaff);
router.patch('/assign', assignStudentValidator, validateRequest, assignStudent);

router.patch('/assign/bulk', bulkAssignValidator, validateRequest, assignStudents);
router.get('/assign/plan', getPlan);
router.patch('/assign/plan', assignmentPlanValidator, validateRequest, applyPlan);

export default router;
