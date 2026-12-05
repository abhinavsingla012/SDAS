import { bulkStudentIds } from './bulkStudentIds.js';
import { body } from 'express-validator';

const counselorIdFields = [
  body('counselorId')
    .optional({ values: 'falsy' })
    .isInt({ min: 1 })
    .withMessage('counselorId must be a positive integer'),
];

export const assignStudentValidator = [
  body('studentId').isInt({ min: 1 }).withMessage('studentId must be a positive integer'),
  ...counselorIdFields,
];

export const bulkAssignValidator = [bulkStudentIds, ...counselorIdFields];

const isPositiveId = (value) => Number.isInteger(value) && value > 0;

export const assignmentPlanValidator = [
  body('assignments').custom((assignments) => {
    if (!Array.isArray(assignments) || assignments.length < 1 || assignments.length > 100
        || assignments.some((item) => !isPositiveId(item?.studentId) || !isPositiveId(item?.counselorId))
        || new Set(assignments.map(({ studentId }) => studentId)).size !== assignments.length) {
      throw new Error('assignments must hold 1 to 100 entries, each with a unique positive studentId and a positive counselorId');
    }
    return true;
  }),
];

export const createStaffValidator = [
  body('name').notEmpty().trim().withMessage('Full name is required'),
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid institutional email'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters long'),
  body('role').optional().isIn(['admin', 'counselor']).withMessage('Invalid role specified'),
];
