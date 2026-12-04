import { useQuery } from '@tanstack/react-query';
import { analyticsOverviewQuery } from '../../api/analytics.js';
import { interventionListQuery } from '../../api/interventions.js';
import { studentListQuery } from '../../api/students.js';
import { percent } from '../../lib/cohortLabels.js';
import styles from './StudentsSummary.module.css';

function startOfMonth() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
}

function Kpi({ label, value, detail, tone }) {
  return (
    <div className={styles.kpi}>
      <dt>{label}</dt>
      <dd className={tone && styles[tone]}>
        <span className="num">{value ?? '—'}</span>
        {detail && <small>{detail}</small>}
      </dd>
    </div>
  );
}

export function StudentsSummary({ isAdmin }) {
  const overview = useQuery(analyticsOverviewQuery({}));
  const unassignedHigh = useQuery({
    ...studentListQuery({ riskLevel: 'high', assignedCounselorId: 'none', limit: 1 }),
    enabled: isAdmin,
  });
  const loggedThisMonth = useQuery(interventionListQuery({ dateFrom: startOfMonth(), limit: 1 }));

  const totals = overview.data?.totals;
  const unassigned = unassignedHigh.data?.meta.total;

  return (
    <header className={styles.head}>
      <div>
        <h1 className={styles.title}>Students</h1>
        {totals && (
          <p className={styles.lede}>
            <b>
              {totals.high} of {totals.students}
            </b>{' '}
            {isAdmin ? 'students score high risk.' : 'of your students score high risk.'}
            {isAdmin && unassigned !== undefined && totals.high > 0 && (
              <> {unassigned ? <><b>{unassigned}</b> of them have no counselor yet.</> : 'All of them have a counselor.'}</>
            )}
          </p>
        )}
      </div>

      {totals && (
        <div className={styles.summary}>
          <div
            className={styles.distribution}
            role="img"
            aria-label={`Risk distribution: ${totals.high} high, ${totals.medium} medium, ${totals.low} low`}
          >
            {['high', 'medium', 'low'].map((level) =>
              totals[level] ? <span key={level} className={styles[`bar-${level}`]} style={{ flexGrow: totals[level] }} /> : null
            )}
          </div>
          <dl className={styles.kpis}>
            <Kpi label="High risk" value={totals.high} detail={`${percent(totals.high, totals.students)}%`} tone="high" />
            {isAdmin ? (
              <Kpi label="Unassigned, high" value={unassigned} detail={`of ${totals.high}`} />
            ) : (
              <Kpi label="Average risk score" value={totals.avgRiskScore} detail="of 100" />
            )}
            <Kpi
              label="Average attendance"
              value={totals.avgAttendance == null ? null : `${totals.avgAttendance}%`}
              detail={totals.avgGpa == null ? null : `GPA ${totals.avgGpa}`}
            />
            <Kpi label="Logged this month" value={loggedThisMonth.data?.meta.total} detail="interventions" />
          </dl>
        </div>
      )}
    </header>
  );
}
