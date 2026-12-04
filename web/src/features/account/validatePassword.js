export function validatePassword({ currentPassword, newPassword, confirmation }) {
  if (newPassword.length < 8) return 'New password must be at least 8 characters';
  if (newPassword !== confirmation) return 'New passwords do not match';
  if (newPassword === currentPassword) return 'New password must differ from current password';
  return null;
}
