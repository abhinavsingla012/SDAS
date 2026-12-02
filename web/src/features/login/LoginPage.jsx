import { useActionState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthContext.js';
import { Button } from '../../design/components/Button.jsx';
import { Card } from '../../design/components/Card.jsx';
import { Field } from '../../design/components/Field.jsx';
import { Brand } from '../../layout/Brand.jsx';
import styles from './LoginPage.module.css';

export function LoginPage() {
  const { status, login } = useAuth();
  const location = useLocation();

  const [state, submit, isPending] = useActionState(async (_previous, formData) => {
    const email = formData.get('email');
    try {
      await login({ email, password: formData.get('password') });
      return { email, error: null };
    } catch (error) {
      return { email, error: error.message };
    }
  }, { email: '', error: null });

  if (status === 'authenticated') {
    return <Navigate to={location.state?.from ?? '/dashboard'} replace />;
  }

  return (
    <main className={styles.page}>
      <Brand />
      <Card className={styles.card}>
        <header>
          <h1 className={styles.title}>Sign in</h1>
          <p className={styles.subtitle}>Access for administrators and counselors.</p>
        </header>
        <form action={submit} className={styles.form}>
          <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={state.email} required />
          <Field label="Password" name="password" type="password" autoComplete="current-password" required />
          {state.error && (
            <p className={styles.error} role="alert">
              {state.error}
            </p>
          )}
          <Button type="submit" disabled={isPending}>
            {isPending ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </Card>
    </main>
  );
}
