import express from 'express';
import { exportStudents, getStudent, getStudentRiskHistory, getStudents, patchStudent, patchStudentStatus, postStudentImport } from '../controllers/studentController.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  exportStudentsValidator,
  listStudentsValidator,
  studentIdParamValidator,
  updateStudentValidator,
  updateStudentStatusValidator,
} from '../validators/studentValidators.js';
import { protect, restrictTo } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', listStudentsValidator, validateRequest, getStudents);
router.get('/export', exportStudentsValidator, validateRequest, exportStudents);
router.post('/import', restrictTo('admin'), express.text({ type: 'text/csv', limit: '1mb' }), postStudentImport);
router.get('/:id', studentIdParamValidator, validateRequest, getStudent);
router.get('/:id/risk-history', studentIdParamValidator, validateRequest, getStudentRiskHistory);
router.patch('/:id/status', studentIdParamValidator, updateStudentStatusValidator, validateRequest, patchStudentStatus);
router.patch('/:id', restrictTo('admin'), studentIdParamValidator, updateStudentValidator, validateRequest, patchStudent);

export default router;
