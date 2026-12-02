import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthContext.js';
import { Card } from '../../design/components/Card.jsx';
import { Brand } from '../../layout/Brand.jsx';
import { ThemeToggle } from '../../layout/ThemeToggle.jsx';
import buttonStyles from '../../design/components/Button.module.css';
import styles from './LandingPage.module.css';

const CAPABILITIES = [
  {
    title: 'Explainable risk scoring',
    body: 'Attendance, GPA, commute distance, economic status and academic history combine into one risk score, with the factors behind it shown.',
  },
  {
    title: 'Student roster',
    body: 'Search and filter students by risk level and see each one’s dropout probability and risk history.',
  },
  {
    title: 'Intervention tracking',
    body: 'Go from an urgent case straight to logging an intervention, with the full history visible on the student’s page.',
  },
  {
    title: 'Cohort analytics',
    body: 'Compare areas and cohorts to see where risk is concentrated and which factors drive it.',
  },
];

export function LandingPage() {
  const { status } = useAuth();
  const cta = status === 'authenticated' ? { to: '/dashboard', label: 'Open dashboard' } : { to: '/login', label: 'Sign in' };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Brand />
        <div className={styles.headerActions}>
          <ThemeToggle />
          <Link to={cta.to} className={`${buttonStyles.button} ${buttonStyles.primary}`}>
            {cta.label}
          </Link>
        </div>
      </header>

      <main>
        <section className={styles.hero}>
          <p className={styles.eyebrow}>Student Dropout Analysis System</p>
          <h1 className={styles.title}>Spot students at risk early and coordinate their support.</h1>
          <p className={styles.lead}>
            SDAS gives school staff one shared view: who is at risk, why, and what has already been done about it.
          </p>
        </section>

        <section className={styles.grid} aria-label="Capabilities">
          {CAPABILITIES.map((item) => (
            <Card key={item.title} as="article">
              <h2 className={styles.cardTitle}>{item.title}</h2>
              <p className={styles.cardBody}>{item.body}</p>
            </Card>
          ))}
        </section>
      </main>
    </div>
  );
}
