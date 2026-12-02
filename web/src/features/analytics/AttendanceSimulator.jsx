import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { attendanceSimulationQuery } from '../../api/analytics.js';
import { RISK_LEVEL_LABELS } from '../../lib/cohortLabels.js';
import styles from './AnalyticsPage.module.css';

const ROWS = [
  ...['high', 'medium', 'low'].map((level) => ({ key: level, label: `${RISK_LEVEL_LABELS[level]} risk`, unit: 'students' })),
  { key: 'avgRiskScore', label: 'Average risk score', unit: '' },
];

function Change({ before, after }) {
  const delta = after - before;
  if (!delta) return <span className={styles.unchanged}>no change</span>;
  return <span className={styles.delta}>{delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`}</span>;
}

export function AttendanceSimulator({ filters }) {
  const [gain, setGain] = useState(10);
  const { data, isPlaceholderData, error } = useQuery(attendanceSimulationQuery(filters, gain));

  return (
    <div className={styles.simulator}>
      <label className={styles.slider}>
        <span>
          Raise every student’s attendance by <strong>{gain} points</strong>
        </span>
        <input type="range" min={5} max={30} step={5} value={gain} onChange={(event) => setGain(Number(event.target.value))} />
      </label>

      {error && <p role="alert">{error.message}</p>}
      {data && (
        <table className={styles.comparison} aria-busy={isPlaceholderData}>
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Measure</span>
              </th>
              <th scope="col">Today</th>
              <th scope="col">After</th>
              <th scope="col">Change</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>{data.before[row.key] ?? '—'}</td>
                <td>{data.after[row.key] ?? '—'}</td>
                <td>
                  <Change before={data.before[row.key] ?? 0} after={data.after[row.key] ?? 0} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={styles.note}>
        Each student is rescored with the server’s risk formula, with attendance capped at 100%. Everything else stays the same.
      </p>
    </div>
  );
}
