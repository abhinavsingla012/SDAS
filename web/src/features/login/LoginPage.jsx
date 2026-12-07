import { useActionState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthContext.js';
import { Button } from '../../design/components/Button.jsx';
import { Field } from '../../design/components/Field.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { cx } from '../../design/cx.js';
import { Brand } from '../../layout/Brand.jsx';
import { ThemeToggle } from '../../layout/ThemeToggle.jsx';
import styles from './LoginPage.module.css';

// A decorative field of students, a few of them flagged, echoing the brand mark.
const CELLS = 112;
const FLAGGED = [6, 19, 21, 34, 47, 52, 66, 73, 87, 95, 101];

const FEATURES = [
  ['Explainable scores', 'Every risk score shows the factors behind it.'],
  ['Coordinated support', 'Interventions, follow-ups and outcomes on one record.'],
  ['School-wide view', 'Cohort analytics and balanced caseloads.'],
];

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
  if (status === 'loading') {
    return <Spinner label="Restoring your session" />;
  }

  return (
    <div className={styles.page}>
      <section className={cx(styles.band, 'tone-brand')} aria-label="About SDAS">
        <Brand />
        <div>
          <p className={styles.eyebrow}>Student Dropout Analysis System</p>
          <p className={styles.headline}>Spot students at risk early, and see that each one gets support.</p>
        </div>
        <div className={styles.field} aria-hidden="true">
          {Array.from({ length: CELLS }, (_, index) => {
            const order = FLAGGED.indexOf(index);
            return (
              <span
                key={index}
                className={cx(styles.cell, order >= 0 && styles.flagged)}
                style={order >= 0 ? { '--order': order } : undefined}
              />
            );
          })}
        </div>
        <ol className={styles.features}>
          {FEATURES.map(([title, body]) => (
            <li key={title}>
              <strong>{title}</strong>
              <span>{body}</span>
            </li>
          ))}
        </ol>
      </section>

      <main className={styles.main}>
        <div className={styles.toolbar}>
          <ThemeToggle />
        </div>
        <div className={styles.panel}>
          <header>
            <h1 className={styles.title}>Sign in</h1>
            <p className={styles.subtitle}>For administrators and counselors.</p>
          </header>
          <form action={submit} className={styles.form}>
            <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={state.email} required />
            <Field label="Password" name="password" type="password" autoComplete="current-password" required />
            {state.error && (
              <p className={styles.error} role="alert">
                {state.error}
              </p>
            )}
            <Button type="submit" disabled={isPending} className={styles.submit}>
              {isPending ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
          <p className={styles.note}>Accounts are created by your school’s administrator.</p>
        </div>
      </main>
    </div>
  );
}
