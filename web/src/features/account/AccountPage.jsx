import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '../../auth/AuthContext.js';
import { Button } from '../../design/components/Button.jsx';
import { Card } from '../../design/components/Card.jsx';
import { Field } from '../../design/components/Field.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { PageHeader } from '../../design/components/PageHeader.jsx';
import { validatePassword } from './validatePassword.js';
import styles from './AccountPage.module.css';

export function AccountPage() {
  const { user, changePassword } = useAuth();
  const [validationError, setValidationError] = useState(null);
  const mutation = useMutation({ mutationFn: changePassword });

  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { currentPassword, newPassword, confirmation } = Object.fromEntries(new FormData(form));
    const message = validatePassword({ currentPassword, newPassword, confirmation });
    setValidationError(message ? { message } : null);
    mutation.reset();
    if (message) return;
    mutation.mutate({ currentPassword, newPassword }, { onSuccess: () => form.reset() });
  }

  return (
    <>
      <PageHeader title="Account" />
      <div className={styles.content}>
        <Card>
          <dl className={styles.profile}>
            <dt>Name</dt><dd>{user.name}</dd>
            <dt>Email</dt><dd>{user.email}</dd>
            <dt>Role</dt><dd className={styles.role}>{user.role}</dd>
          </dl>
        </Card>
        <Card aria-labelledby="change-password-heading">
          <h2 id="change-password-heading" className={styles.heading}>Change password</h2>
          <form onSubmit={submit} className={styles.form}>
            <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" required disabled={mutation.isPending} />
            <Field label="New password" name="newPassword" type="password" autoComplete="new-password" required disabled={mutation.isPending} />
            <Field label="Confirm new password" name="confirmation" type="password" autoComplete="new-password" required disabled={mutation.isPending} />
            <FormError error={validationError || mutation.error} />
            {mutation.isSuccess && <p role="status">Password changed.</p>}
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Changing password…' : 'Change password'}
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
