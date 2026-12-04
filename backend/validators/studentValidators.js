import { body, param, query } from 'express-validator';

export const exportStudentsValidator = [
  query('sort').optional().isString().trim(),
  query('search').optional().isString().trim(),
  query('area').optional().isString().trim(),
  query('economicStatus').optional().isString().trim(),
  query('riskLevel').optional().isIn(['all', 'low', 'medium', 'high']).withMessage('riskLevel must be low, medium or high'),
  query('assignedCounselorId')
    .optional()
    .custom((value) => value === 'none' || /^[1-9]\d*$/.test(value))
    .withMessage('assignedCounselorId must be a positive integer or "none"'),
  query('grade').optional().isInt({ min: 1 }).withMessage('grade must be a positive integer'),
  query('attendanceMin').optional().isFloat({ min: 0, max: 100 }).withMessage('attendanceMin must be between 0 and 100'),
  query('attendanceMax').optional().isFloat({ min: 0, max: 100 }).withMessage('attendanceMax must be between 0 and 100'),
  query('gpaMin').optional().isFloat({ min: 0, max: 10 }).withMessage('gpaMin must be between 0 and 10'),
  query('gpaMax').optional().isFloat({ min: 0, max: 10 }).withMessage('gpaMax must be between 0 and 10'),
];

export const listStudentsValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100'),
  ...exportStudentsValidator,
];

export const studentIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Student id must be a positive integer'),
];

export const updateStudentValidator = [
  body('attendance').optional().isFloat({ min: 0, max: 100 }).withMessage('attendance must be between 0 and 100').toFloat(),
  body('gpa').optional().isFloat({ min: 0, max: 10 }).withMessage('gpa must be between 0 and 10').toFloat(),
  body('grade').optional().isInt({ min: 1, max: 12 }).withMessage('grade must be between 1 and 12').toInt(),
  body().custom((value) => ['attendance', 'gpa', 'grade'].some((key) => value?.[key] !== undefined))
    .withMessage('Provide at least one of attendance, gpa or grade'),
];
