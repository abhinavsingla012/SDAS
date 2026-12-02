import { param } from 'express-validator';

export const notificationIdParamValidator = [
  param('id').isMongoId().withMessage('Notification id is not valid'),
];
