import { useQuery } from '@tanstack/react-query';
import { analyticsInterventionsQuery } from '../../api/analytics.js';
import chart from '../../design/charts/RiskBreakdown.module.css';
import { Card } from '../../design/components/Card.jsx';
import { FormError } from '../../design/components/FormError.jsx';
import { Spinner } from '../../design/components/Spinner.jsx';
import { INTERVENTION_TYPE_LABELS } from '../../lib/interventionTypes.js';
import styles from './AnalyticsPage.module.css';

const outcomes = [
  ['improved', 'Improved', 'var(--color-text)'],
  ['noChange', 'No change', 'var(--color-border-strong)'],
  ['worse', 'Worse', 'repeating-linear-gradient(135deg, var(--color-border-strong) 0 2px, transparent 2px 5px)'],
];

function riskChange({ measured, avgRiskChange }) {
  if (!measured) return 'Not enough data';
  const sign = avgRiskChange < 0 ? '−' : avgRiskChange > 0 ? '+' : '';
  return `${sign}${Math.abs(avgRiskChange).toFixed(1)} pts, n = ${measured}`;
}

export function WhatWorksCard({ filters }) {
  const { data, error, isPending } = useQuery(analyticsInterventionsQuery(filters));

  return (
    <Card className={styles.outcomes}>
      <h2 className={styles.cardTitle}>What works</h2>
      {isPending && <Spinner label="Loading intervention outcomes" />}
      <FormError error={error} />
      {data && (
        <>
          <p className={styles.cardNote}>Counselor ratings and average observed risk change after interventions.</p>
          <ul className={chart.legend}>
            {outcomes.map(([key, label, color]) => (
              <li key={key}><span className={chart.swatch} style={{ background: color }} />{label}</li>
            ))}
          </ul>
          <ul className={chart.rows}>
            {data.map((row) => {
              const label = INTERVENTION_TYPE_LABELS[row.type];
              const counts = `${row.logged} logged · ${row.rated} rated`;
              const split = outcomes.map(([key, text]) => `${row[key]} ${text.toLowerCase()}`).join(', ');
              const change = riskChange(row);
              return (
                <li key={row.type} className={`${chart.row} ${styles.interventionRow}`} tabIndex={0}
                  aria-label={`${label}, ${counts}, ${split}. Average risk change: ${change}`}>
                  <span><strong>{label}</strong><br />{counts}</span>
                  <span className={chart.bar} aria-hidden="true">
                    {outcomes.filter(([key]) => row[key] > 0).map(([key, , color]) => (
                      <span key={key} className={chart.segment} style={{ flexGrow: row[key], background: color }} />
                    ))}
                  </span>
                  <span>{change}</span>
                  <span className={chart.tooltip} aria-hidden="true">{split}</span>
                </li>
              );
            })}
          </ul>
          <details className={styles.outcomeTable}>
            <summary>Show as table</summary>
            <table>
              <thead>
                <tr>
                  {['Type', 'Logged', 'Rated', ...outcomes.map(([, label]) => label), 'Avg. risk change'].map((label) => (
                    <th key={label} scope="col">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr key={row.type}>
                    <th scope="row">{INTERVENTION_TYPE_LABELS[row.type]}</th>
                    <td>{row.logged}</td>
                    <td>{row.rated}</td>
                    {outcomes.map(([key]) => <td key={key}>{row[key]}</td>)}
                    <td>{riskChange(row)}</td>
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
