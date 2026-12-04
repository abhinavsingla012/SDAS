import { body } from 'express-validator';

export const loginValidator = [
  body('email').isEmail().withMessage('Please provide a valid email').normalizeEmail(),
  body('password').isString().isLength({ min: 6 }).withMessage('Password is required'),
];

export const passwordValidator = [
  body('currentPassword').isString().withMessage('Current password is required').bail()
    .notEmpty().withMessage('Current password is required'),
  body('newPassword')
    .isString().withMessage('New password is required').bail()
    .isLength({ min: 8 }).withMessage('New password must be at least 8 characters').bail()
    .custom((value, { req }) => value !== req.body.currentPassword)
    .withMessage('New password must differ from current password'),
];
