import { useQuery } from '@tanstack/react-query';
import { analyticsOutcomesQuery } from '../../api/analytics.js';
import { Card } from '../../design/components/Card.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { RISK_LEVEL_LABELS } from '../../lib/cohortLabels.js';
import styles from './AnalyticsPage.module.css';

export function OutcomesCard({ filters }) {
  const { data, error, isPending } = useQuery(analyticsOutcomesQuery(filters));

  return (
    <Card className={styles.outcomes}>
      <h2 className={styles.cardTitle}>Outcomes</h2>
      {isPending && <Spinner label="Loading outcomes" />}
      <FormError error={error} />
      {data && (
        <>
          <ul className={styles.outcomeBands}>
            {data.bands.map(({ level, droppedOut, graduated, dropoutRate }) => (
              <li key={level}>
                <span>
                  <strong>{RISK_LEVEL_LABELS[level]}</strong>{' · '}
                  {dropoutRate === null
                    ? 'No dropouts or graduations'
                    : `${droppedOut} of ${droppedOut + graduated} dropped out, ${Math.round(dropoutRate * 100)}%`}
                </span>
                {dropoutRate !== null && (
                  <div className={styles.outcomeTrack} aria-hidden="true">
                    <div style={{ width: `${dropoutRate * 100}%`, background: `var(--chart-risk-${level})` }} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          {data.dropouts > 0 && (
            <p>{Math.round(data.flaggedBeforeDropout * data.dropouts)} of {data.dropouts} dropouts were flagged medium or high beforehand.</p>
          )}
          {data.knownOutcomes < 10 && <p className={styles.cardNote}>Too few recorded outcomes to judge how well the risk bands predicted dropout.</p>}
          {data.missingRisk > 0 && <p className={styles.cardNote}>Exits with no recorded risk band ({data.missingRisk}) are excluded.</p>}
          <details className={styles.outcomeTable}>
            <summary>Show as table</summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">Risk</th>
                  <th scope="col">Dropped out</th>
                  <th scope="col">Graduated</th>
                  <th scope="col">Transferred</th>
                </tr>
              </thead>
              <tbody>
                {data.bands.map(({ level, droppedOut, graduated, transferred }) => (
                  <tr key={level}>
                    <th scope="row">{RISK_LEVEL_LABELS[level]}</th>
                    <td>{droppedOut}</td>
                    <td>{graduated}</td>
                    <td>{transferred}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </Card>
  );
}
