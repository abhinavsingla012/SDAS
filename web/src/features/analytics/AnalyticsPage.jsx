import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { analyticsOverviewQuery } from '../../api/analytics.js';
import { useAuth } from '../../auth/AuthContext.js';
import { MeterList } from '../../design/charts/MeterList.jsx';
import { RiskBreakdown } from '../../design/charts/RiskBreakdown.jsx';
import { Button } from '../../design/components/Button.jsx';
import { Card } from '../../design/components/Card.jsx';
import { EmptyState } from '../../design/components/EmptyState.jsx';
import { Field } from '../../design/components/Field.jsx';
import { PageHeader } from '../../design/components/PageHeader.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { StatRow, StatTile } from '../../design/components/StatTile.jsx';
import { AREA_LABELS, INCOME_LABELS, percent } from '../../lib/cohortLabels.js';
import { AttendanceSimulator } from './AttendanceSimulator.jsx';
import { buildFindings } from './findings.js';
import { OutcomesCard } from './OutcomesCard.jsx';
import { WhatWorksCard } from './WhatWorksCard.jsx';
import styles from './AnalyticsPage.module.css';

const FILTERS = [
  { key: 'area', label: 'Area', all: 'All areas', labels: AREA_LABELS },
  { key: 'economicStatus', label: 'Income group', all: 'All income groups', labels: INCOME_LABELS },
];

export function AnalyticsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = Object.fromEntries(FILTERS.map(({ key }) => [key, searchParams.get(key) ?? '']));
  const hasFilters = Object.values(filters).some(Boolean);
  const { data, error, isPending, isPlaceholderData } = useQuery(analyticsOverviewQuery(filters));

  function setFilter(key, value) {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }

  const totals = data?.totals;
  const findings = data ? buildFindings(data) : [];

  return (
    <>
      <PageHeader
        title="Analytics"
        description={user.role === 'admin' ? 'Dropout risk across every student.' : 'Dropout risk across the students assigned to you.'}
      />

      <div className={styles.filters}>
        {FILTERS.map(({ key, label, all, labels }) => (
          <Field key={key} as="select" label={label} value={filters[key]} onChange={(event) => setFilter(key, event.target.value)}>
            <option value="">{all}</option>
            {Object.entries(labels).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </Field>
        ))}
        {hasFilters && (
          <Button variant="ghost" onClick={() => setSearchParams({})}>
            Clear filters
          </Button>
        )}
      </div>

      {isPending && <Spinner label="Loading analytics" />}
      {error && (
        <EmptyState tone="error" title="Couldn’t load analytics">
          {error.message}
        </EmptyState>
      )}
      {totals?.students === 0 && <EmptyState title="No students match these filters" />}

      {totals?.students > 0 && (
        <div className={styles.content} aria-busy={isPlaceholderData}>
          <StatRow>
            <StatTile label="Students" value={totals.students} detail={`Average risk score ${totals.avgRiskScore}`} />
            <StatTile label="High risk" value={totals.high} detail={`${percent(totals.high, totals.students)}% of students`} />
            <StatTile label="Medium risk" value={totals.medium} detail={`${percent(totals.medium, totals.students)}% of students`} />
            <StatTile label="Average attendance" value={`${totals.avgAttendance}%`} detail={`Average GPA ${totals.avgGpa}`} />
          </StatRow>

          {findings.length > 0 && (
            <Card className={styles.findings}>
              <h2 className={styles.cardTitle}>Key findings</h2>
              <ul>
                {findings.map((finding) => (
                  <li key={finding}>{finding}</li>
                ))}
              </ul>
            </Card>
          )}

          <div className={styles.grid}>
            <Card>
              <h2 className={styles.cardTitle}>Risk by area</h2>
              <RiskBreakdown
                groupLabel="Area"
                rows={data.byArea.map((row) => ({ ...row, key: row.area, label: AREA_LABELS[row.area] }))}
              />
            </Card>
            <Card>
              <h2 className={styles.cardTitle}>Risk by income group</h2>
              <RiskBreakdown
                groupLabel="Income group"
                rows={data.byEconomicStatus.map((row) => ({ ...row, key: row.economicStatus, label: INCOME_LABELS[row.economicStatus] }))}
              />
            </Card>
            <Card>
              <h2 className={styles.cardTitle}>Risk by grade</h2>
              <RiskBreakdown
                groupLabel="Grade"
                rows={data.byGrade.map((row) => ({ ...row, key: row.grade, label: `Grade ${row.grade}` }))}
              />
            </Card>
            <Card>
              <h2 className={styles.cardTitle}>What high-risk students have in common</h2>
              {totals.high > 0 ? (
                <>
                  <p className={styles.cardNote}>Share of the {totals.high} high-risk students with each factor.</p>
                  <MeterList rows={data.riskFactors.map((factor) => ({ ...factor, count: factor.students }))} />
                </>
              ) : (
                <p className={styles.cardNote}>No high-risk students match these filters.</p>
              )}
            </Card>
          </div>

          <Card>
            <h2 className={styles.cardTitle}>What if attendance improved?</h2>
            <AttendanceSimulator filters={filters} />
          </Card>
        </div>
      )}

      <OutcomesCard filters={filters} />
      <WhatWorksCard filters={filters} />
    </>
  );
}
