import { expect, it } from 'vitest';
import { validatePassword } from './validatePassword.js';

it.each([
  ['oldPassword', 'short', 'short', 'New password must be at least 8 characters'],
  ['oldPassword', 'new-pass', 'different', 'New passwords do not match'],
  ['oldPassword', 'oldPassword', 'oldPassword', 'New password must differ from current password'],
  ['oldPassword', 'new-pass', 'new-pass', null],
])('validates a password change (case %#)', (currentPassword, newPassword, confirmation, error) => {
  expect(validatePassword({ currentPassword, newPassword, confirmation })).toBe(error);
});
