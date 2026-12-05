import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { interventionListQuery } from '../../api/interventions.js';
import { Button } from '../../design/components/Button.jsx';
import { cx } from '../../design/cx.js';
import { AREA_LABELS, INCOME_LABELS } from '../../lib/cohortLabels.js';
import { formatDate } from '../../lib/formatDate.js';
import { INTERVENTION_TYPE_LABELS } from '../../lib/interventionTypes.js';
import { RiskScale } from './RiskScale.jsx';
import { ScoreBuildUp } from './ScoreBuildUp.jsx';
import { ScoreTrend } from './ScoreTrend.jsx';
import { StudentStatus } from './StudentStatus.jsx';
import styles from './StudentRecordPanel.module.css';

const LEVEL_LABELS = { high: 'High risk', medium: 'Medium risk', low: 'Low risk' };
const PARENT_EDUCATION_LABELS = { none: 'None', primary: 'Primary', secondary: 'Secondary', graduate: 'Graduate' };

function trendSentence({ points, change }) {
  if (change === null) return null;
  if (change === 0) return `No change over ${points.length} months`;
  return `${change > 0 ? '+' : '−'}${Math.abs(change)} points over ${points.length} months`;
}

export function StudentRecordPanel({ student, counselorName }) {
  const { search } = useLocation();
  const latest = useQuery(interventionListQuery({ studentId: student.id, sort: '-date', limit: 1 }));
  const intervention = latest.data?.data[0];
  const linkState = { listSearch: search };

  return (
    <aside className={styles.panel} aria-labelledby="record-panel-name">
      <p className={styles.kicker}>
        #{String(student.id).padStart(3, '0')} · Grade {student.grade} · {AREA_LABELS[student.area] ?? student.area} ·{' '}
        {INCOME_LABELS[student.economicStatus] ?? student.economicStatus} ·{' '}
        {student.assignedCounselorId ? `Counselor ${counselorName}` : 'No counselor'}
      </p>
      <h2 id="record-panel-name" className={styles.name}>
        {student.name}
      </h2>

      <div className={styles.headline}>
        <span className={cx(styles.score, 'num', styles[student.riskLevel])}>{student.riskScore}</span>
        <p>
          <b>{LEVEL_LABELS[student.riskLevel]}</b>
          <br />
          {student.dropoutProbability}% estimated dropout probability
          {trendSentence(student.trend ?? { points: [], change: null }) && (
            <>
              <br />
              {trendSentence(student.trend)}
            </>
          )}
        </p>
      </div>
      <RiskScale score={student.riskScore} />
      <StudentStatus key={student.id} student={student} />

      <div className={styles.actions}>
        <Button as={Link} to={`/students/${student.id}`} state={linkState}>
          Open full record
        </Button>
        <Button as={Link} to={`/students/${student.id}#log`} state={linkState} variant="secondary">
          Log intervention
        </Button>
      </div>

      <h3 className={styles.heading}>
        Score build-up <span>rule → points</span>
      </h3>
      <ScoreBuildUp student={student} />

      <h3 className={styles.heading}>
        Risk score by month <span>bands at 35 and 65</span>
      </h3>
      <ScoreTrend values={student.trend?.points ?? []} level={student.riskLevel} />

      <h3 className={styles.heading}>Record</h3>
      <dl className={styles.record}>
        {[
          ['Attendance', `${student.attendance}%`],
          ['GPA', `${student.gpa.toFixed(1)} / 10`],
          ['Distance from school', `${student.distanceFromSchool} km`],
          ['Previous failures', student.previousFailures],
          ['Parent education', PARENT_EDUCATION_LABELS[student.parentEducation] ?? student.parentEducation],
          ['Scholarship', student.hasScholarship ? 'Yes' : 'No'],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <h3 className={styles.heading}>
        Latest intervention {latest.data && <span>{latest.data.meta.total} logged</span>}
      </h3>
      {latest.error && <p className={styles.muted}>{latest.error.message}</p>}
      {latest.data && !intervention && <p className={styles.muted}>None logged yet.</p>}
      {intervention && (
        <div className={styles.intervention}>
          <p className={styles.when}>
            {INTERVENTION_TYPE_LABELS[intervention.type] ?? intervention.type} <time dateTime={intervention.date}>{formatDate(intervention.date)}</time>
          </p>
          {intervention.note && <p>{intervention.note}</p>}
          {intervention.createdByName && <p className={styles.muted}>Logged by {intervention.createdByName}</p>}
        </div>
      )}
    </aside>
  );
}
