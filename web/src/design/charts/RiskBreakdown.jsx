import { cx } from '../cx.js';
import { percent, RISK_LEVEL_LABELS } from '../../lib/cohortLabels.js';
import styles from './RiskBreakdown.module.css';

const LEVELS = ['high', 'medium', 'low'];

function describe(row) {
  const parts = LEVELS.map((level) => `${row[level]} ${RISK_LEVEL_LABELS[level].toLowerCase()} risk`);
  return `${row.label}: ${row.students} students, ${parts.join(', ')}`;
}

export function RiskBreakdown({ rows, groupLabel }) {
  return (
    <figure className={styles.chart}>
      <ul className={styles.legend} aria-hidden="true">
        {LEVELS.map((level) => (
          <li key={level}>
            <span className={cx(styles.swatch, styles[level])} />
            {RISK_LEVEL_LABELS[level]} risk
          </li>
        ))}
      </ul>

      <ul className={styles.rows}>
        {rows.map((row) => (
          <li key={row.key} className={styles.row} tabIndex={0} aria-label={describe(row)}>
            <span className={styles.label}>{row.label}</span>
            <span className={styles.bar} aria-hidden="true">
              {LEVELS.filter((level) => row[level] > 0).map((level) => (
                <span key={level} className={cx(styles.segment, styles[level])} style={{ flexGrow: row[level] }} />
              ))}
            </span>
            <span className={styles.figure} aria-hidden="true">
              {percent(row.high, row.students)}% high
            </span>
            <span className={styles.tooltip} aria-hidden="true">
              <span className={styles.tooltipTitle}>
                {row.label} · {row.students} students
              </span>
              {LEVELS.map((level) => (
                <span key={level} className={styles.tooltipRow}>
                  <span className={cx(styles.key, styles[level])} />
                  <strong>{row[level]}</strong> {RISK_LEVEL_LABELS[level].toLowerCase()} ({percent(row[level], row.students)}%)
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>

      <details className={styles.table}>
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">{groupLabel}</th>
              <th scope="col">Students</th>
              {LEVELS.map((level) => (
                <th key={level} scope="col">
                  {RISK_LEVEL_LABELS[level]}
                </th>
              ))}
              <th scope="col">Avg. score</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>{row.students}</td>
                {LEVELS.map((level) => (
                  <td key={level}>{row[level]}</td>
                ))}
                <td>{row.avgRiskScore}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
