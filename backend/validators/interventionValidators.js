import { bulkStudentIds } from './bulkStudentIds.js';
import { body, param, query } from 'express-validator';
import { INTERVENTION_OUTCOMES, INTERVENTION_TYPES } from '../models/Intervention.js';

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
  body('followUpDate').optional().custom(isFollowUpDate)
    .withMessage('followUpDate must be a YYYY-MM-DD date from today up to one year ahead'),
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

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// The browser's local today is within a day of UTC today; the date input enforces the exact range.
function isFollowUpDate(value) {
  const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  return isCalendarDate(value) && value >= day(-1) && value <= day(367);
}

export const updateFollowUpValidator = [
  body().custom((value) => {
    const keys = Object.keys(value ?? {});
    return keys.length === 1 && (value.done === true || isFollowUpDate(value.followUpDate));
  }).withMessage('Send either done: true or a followUpDate (YYYY-MM-DD) from today up to one year ahead'),
];

export const listFollowUpsValidator = [
  query('today').custom(isCalendarDate).withMessage('today must be a date in YYYY-MM-DD format'),
  query('counselorId').optional().isInt({ min: 1, max: Number.MAX_SAFE_INTEGER }),
];

export const updateOutcomeValidator = [
  body().custom((value) =>
    Object.keys(value ?? {}).length === 1
    && (value.outcome === null || INTERVENTION_OUTCOMES.includes(value.outcome))
  ).withMessage('Send only outcome: improved, no_change, worse, or null'),
];
