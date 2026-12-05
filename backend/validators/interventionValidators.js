import { bulkStudentIds } from './bulkStudentIds.js';
import { body, param, query } from 'express-validator';
import { INTERVENTION_TYPES } from '../models/Intervention.js';

export const listInterventionsValidator = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100'),
  query('sort').optional().isString().trim(),
  query('studentId').optional().isInt({ min: 1 }).withMessage('studentId must be a positive integer'),
  query('createdById').optional().isInt({ min: 1 }).withMessage('createdById must be a positive integer'),
  query('type').optional().isString().trim(),
  query('dateFrom').optional().isISO8601({ strict: true }).withMessage('dateFrom must be an ISO 8601 date'),
];

const interventionFields = [
  body('type').isIn(INTERVENTION_TYPES).withMessage(`type must be one of: ${INTERVENTION_TYPES.join(', ')}`),
  body('note')
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage('Note must be between 10 and 2000 characters'),
];

export const createInterventionValidator = [
  body('studentId').isInt({ min: 1 }).withMessage('Student ID must be a positive integer'),
  ...interventionFields,
];

export const bulkInterventionValidator = [bulkStudentIds, ...interventionFields];

export const interventionIdParamValidator = [
  param('id').isInt({ min: 1 }).withMessage('Intervention id must be a positive integer'),
];
