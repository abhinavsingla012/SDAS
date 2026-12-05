import { body } from 'express-validator';

export const bulkStudentIds = body('studentIds').custom((ids) => {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100
      || ids.some((id) => !Number.isInteger(id) || id <= 0)
      || new Set(ids).size !== ids.length) {
    throw new Error('studentIds must contain 1 to 100 unique positive integers');
  }
  return true;
});
