import { FollowUpQueue } from './FollowUpQueue.jsx';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { analyticsOverviewQuery } from '../../api/analytics.js';
import { interventionListQuery } from '../../api/interventions.js';
import { studentListQuery } from '../../api/students.js';
import { useAuth } from '../../auth/AuthContext.js';
import { RiskBreakdown } from '../../design/charts/RiskBreakdown.jsx';
import { Badge } from '../../design/components/Badge.jsx';
import { Card } from '../../design/components/Card.jsx';
import { EmptyState } from '../../design/components/EmptyState.jsx';
import { PageHeader } from '../../design/components/PageHeader.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { StatRow, StatTile } from '../../design/components/StatTile.jsx';
import { AREA_LABELS, percent } from '../../lib/cohortLabels.js';
import { formatDate } from '../../lib/formatDate.js';
import { INTERVENTION_TYPE_LABELS } from '../../lib/interventionTypes.js';
import styles from './DashboardPage.module.css';

export function DashboardPage() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const overview = useQuery(analyticsOverviewQuery({}));
  const urgent = useQuery(studentListQuery({ riskLevel: 'high', sort: '-riskScore', limit: 5 }));
  const recent = useQuery(interventionListQuery({ sort: '-date', limit: 5 }));

  const totals = overview.data?.totals;

  return (
    <>
      <PageHeader
        title={`Hello, ${user.name.split(' ')[0]}`}
        description={isAdmin ? 'An overview of every student.' : 'An overview of the students assigned to you.'}
      />

      {overview.isPending && <Spinner label="Loading overview" />}
      {overview.error && (
        <EmptyState tone="error" title="Couldn’t load the overview">
          {overview.error.message}
        </EmptyState>
      )}

      {totals && (
        <StatRow>
          <StatTile label="Students" value={totals.students} />
          <StatTile
            label="High risk"
            value={totals.high}
            detail={
              totals.high > 0 ? (
                <Link to="/students?risk=high">{percent(totals.high, totals.students)}% of students →</Link>
              ) : (
                'None right now'
              )
            }
          />
          <StatTile label="Average attendance" value={totals.avgAttendance == null ? '—' : `${totals.avgAttendance}%`} />
          {isAdmin ? (
            <StatTile
              label="Without a counselor"
              value={totals.unassigned}
              detail={totals.unassigned > 0 ? <Link to="/counselors">Assign students →</Link> : 'Everyone is assigned'}
            />
          ) : (
            <StatTile label="Average risk score" value={totals.avgRiskScore ?? '—'} detail="Out of 100" />
          )}
        </StatRow>
      )}

      <FollowUpQueue />

      <div className={styles.grid}>
        <Card>
          <header className={styles.cardHeader}>
            <h2>Highest risk</h2>
            <Link to="/students?risk=high">All high-risk students →</Link>
          </header>
          {urgent.data?.data.length === 0 && <p className={styles.muted}>No high-risk students.</p>}
          <ul className={styles.list}>
            {urgent.data?.data.map((student) => (
              <li key={student.id}>
                <Link to={`/students/${student.id}`} className={styles.item}>
                  <span>
                    <span className={styles.name}>{student.name}</span>
                    <span className={styles.meta}>
                      Grade {student.grade} · {AREA_LABELS[student.area]} · {student.attendance}% attendance
                    </span>
                  </span>
                  <Badge tone="high">Score {student.riskScore}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <header className={styles.cardHeader}>
            <h2>Recent interventions</h2>
            <Link to="/interventions">All interventions →</Link>
          </header>
          {recent.data?.data.length === 0 && <p className={styles.muted}>No interventions logged yet.</p>}
          <ul className={styles.list}>
            {recent.data?.data.map((item) => (
              <li key={item.id}>
                <Link to={`/students/${item.studentId}`} className={styles.item}>
                  <span>
                    <span className={styles.name}>{item.studentName}</span>
                    <span className={styles.meta}>
                      {INTERVENTION_TYPE_LABELS[item.type] ?? item.type} · {item.createdByName} · {formatDate(item.date)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        {overview.data && totals.students > 0 && (
          <Card className={styles.wide}>
            <header className={styles.cardHeader}>
              <h2>Risk by area</h2>
              <Link to="/analytics">Open analytics →</Link>
            </header>
            <RiskBreakdown
              groupLabel="Area"
              rows={overview.data.byArea.map((row) => ({ ...row, key: row.area, label: AREA_LABELS[row.area] }))}
            />
          </Card>
        )}
      </div>
    </>
  );
}
