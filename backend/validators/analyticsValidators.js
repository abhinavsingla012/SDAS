import { query } from 'express-validator';
import { Student } from '../models/Student.js';

const enumValues = (field) => Student.schema.path(field).enumValues;

export const analyticsScopeValidator = [
  query('area').optional().isIn(enumValues('area')).withMessage(`area must be one of ${enumValues('area').join(', ')}`),
  query('economicStatus')
    .optional()
    .isIn(enumValues('economicStatus'))
    .withMessage(`economicStatus must be one of ${enumValues('economicStatus').join(', ')}`),
  query('grade').optional().isInt({ min: 1, max: 12 }).withMessage('grade must be between 1 and 12').toInt(),
];

export const attendanceSimulationValidator = [
  ...analyticsScopeValidator,
  query('gain').isInt({ min: 1, max: 50 }).withMessage('gain must be a whole number between 1 and 50').toInt(),
];
