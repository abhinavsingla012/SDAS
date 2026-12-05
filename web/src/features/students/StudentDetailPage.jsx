import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router';
import { interventionListQuery } from '../../api/interventions.js';
import { riskHistoryQuery, studentQuery } from '../../api/students.js';
import { counselorsQuery } from '../../api/users.js';
import { useAuth } from '../../auth/AuthContext.js';
import { RiskBadge } from '../../design/components/Badge.jsx';
import { Card } from '../../design/components/Card.jsx';
import { EmptyState } from '../../design/components/EmptyState.jsx';
import { PageHeader } from '../../design/components/PageHeader.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { AssignCounselorForm } from './AssignCounselorForm.jsx';
import { InterventionTimeline } from './InterventionTimeline.jsx';
import { LogInterventionForm } from './LogInterventionForm.jsx';
import { MetricsForm } from './MetricsForm.jsx';
import { RiskLevers } from './RiskLevers.jsx';
import { RiskScale } from './RiskScale.jsx';
import { RiskTrendChart } from './RiskTrendChart.jsx';
import { getGuidance } from './riskGuidance.js';
import { ScoreBuildUp } from './ScoreBuildUp.jsx';
import { StudentStatus } from './StudentStatus.jsx';
import styles from './StudentDetailPage.module.css';

const AREA_LABELS = { rural: 'Rural', 'semi-urban': 'Semi-urban', urban: 'Urban' };
const INCOME_LABELS = { low: 'Low income', mid: 'Middle income', high: 'High income' };
const PARENT_EDUCATION_LABELS = { none: 'None', primary: 'Primary', secondary: 'Secondary', graduate: 'Graduate' };

function counselorName(student, user, counselors) {
  if (!student.assignedCounselorId) return 'Unassigned';
  if (user.role === 'counselor') return user.name;
  return counselors?.find((c) => c.id === student.assignedCounselorId)?.name ?? `Counselor #${student.assignedCounselorId}`;
}

function Section({ title, id, children }) {
  return (
    <Card className={styles.section} id={id}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children}
    </Card>
  );
}

export function StudentDetailPage() {
  const studentId = Number(useParams().id);
  const location = useLocation();
  const { user } = useAuth();

  const student = useQuery(studentQuery(studentId));
  const history = useQuery(riskHistoryQuery(studentId));
  const interventions = useQuery(interventionListQuery({ studentId, sort: '-date', limit: 50 }));
  const counselors = useQuery({ ...counselorsQuery(), enabled: user.role === 'admin' });
  const loaded = Boolean(student.data);

  useEffect(() => {
    if (loaded && location.hash === '#log') document.getElementById('log')?.scrollIntoView();
  }, [loaded, location.hash]);

  const backLink = (
    <Link to={`/students${location.state?.listSearch ?? ''}`} className={styles.back}>
      ← All students
    </Link>
  );

  if (student.isPending) return <Spinner label="Loading student" />;
  if (student.error) {
    return (
      <>
        {backLink}
        <EmptyState tone="error" title="Couldn’t load this student">
          {student.error.message}
        </EmptyState>
      </>
    );
  }

  const s = student.data;
  const guidance = getGuidance(s.riskFactors);

  return (
    <>
      {backLink}
      <PageHeader
        title={s.name}
        description={`Grade ${s.grade} · ${AREA_LABELS[s.area] ?? s.area} · ${INCOME_LABELS[s.economicStatus] ?? s.economicStatus}`}
        actions={<RiskBadge level={s.riskLevel} />}
      />

      <dl className={styles.stats}>
        {[
          ['Risk score', `${s.riskScore}`, '/100'],
          ['Dropout probability', `${s.dropoutProbability}%`],
          ['Attendance', `${s.attendance}%`],
          ['GPA', s.gpa.toFixed(1), '/10'],
        ].map(([label, value, suffix]) => (
          <Card key={label} className={styles.stat}>
            <dt className={styles.statLabel}>{label}</dt>
            <dd className={styles.statValue}>
              {value}
              {suffix && <span className={styles.statSuffix}>{suffix}</span>}
            </dd>
          </Card>
        ))}
      </dl>

      <div className={styles.columns}>
        <div className={styles.column}>
          <Section title="Score build-up">
            <RiskScale score={s.riskScore} />
            <ScoreBuildUp student={s} />
          </Section>

          <Section title="What would lower this risk">
            <RiskLevers student={s} />
          </Section>

          <Section title="Suggested next steps">
            <ul className={styles.steps}>
              {guidance.map((step) => (
                <li key={step.action}>{step.action}</li>
              ))}
            </ul>
          </Section>

          <Section title="Risk trend">
            {history.isPending && <Spinner label="Loading risk history" />}
            {history.error && <p className={styles.muted}>{history.error.message}</p>}
            {history.data?.length === 0 && <p className={styles.muted}>No risk history recorded yet.</p>}
            {history.data?.length > 0 && <RiskTrendChart history={history.data} />}
          </Section>
        </div>

        <div className={styles.column}>
          <Section title="Profile">
            <StudentStatus key={s.id} student={s} />
            <dl className={styles.details}>
              {[
                ['Counselor', counselorName(s, user, counselors.data)],
                ['Gender', s.gender === 'female' ? 'Female' : 'Male'],
                ['Parent education', PARENT_EDUCATION_LABELS[s.parentEducation] ?? s.parentEducation],
                ['Distance from school', `${s.distanceFromSchool} km`],
                ['Previous failures', s.previousFailures],
                ['Scholarship', s.hasScholarship ? 'Yes' : 'No'],
              ].map(([label, value]) => (
                <div key={label} className={styles.detail}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </Section>

          {user.role === 'admin' && (
            <Section title="Admin controls">
              {counselors.data && <AssignCounselorForm key={s.assignedCounselorId ?? 'none'} student={s} counselors={counselors.data} />}
              <hr className={styles.divider} />
              <MetricsForm student={s} />
            </Section>
          )}

          <Section title="Interventions" id="log">
            <LogInterventionForm studentId={s.id} suggestedType={guidance[0].type} />
            <hr className={styles.divider} />
            {interventions.isPending && <Spinner label="Loading interventions" />}
            {interventions.error && <p className={styles.muted}>{interventions.error.message}</p>}
            {interventions.data?.data.length === 0 && <p className={styles.muted}>No interventions logged yet.</p>}
            {interventions.data?.data.length > 0 && <InterventionTimeline interventions={interventions.data.data} />}
          </Section>
        </div>
      </div>
    </>
  );
}
