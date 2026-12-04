import { cx } from '../../design/cx.js';
import { scoreBuildUp } from '../../lib/riskScore.js';
import styles from './ScoreBuildUp.module.css';

const signed = (points) => (points > 0 ? `+${points}` : `−${Math.abs(points)}`);

export function ScoreBuildUp({ student }) {
  const rules = scoreBuildUp(student);

  if (!rules.length) return <p className={styles.empty}>No scoring rule applies, so the score is 0.</p>;

  return (
    <ul className={styles.list}>
      {rules.map((rule) => (
        <li key={rule.key} className={styles.row}>
          <span className={styles.label}>
            {rule.label} <small>{rule.value}</small>
          </span>
          <span className={styles.track} aria-hidden="true">
            <span
              className={cx(styles.bar, rule.points < 0 && styles.relief)}
              style={{ left: `${rule.from}%`, width: `${rule.to - rule.from}%` }}
            />
          </span>
          <b className={styles.points}>{signed(rule.points)}</b>
        </li>
      ))}
      <li className={cx(styles.row, styles.total)}>
        <span className={styles.label}>Total</span>
        <span className={styles.track} aria-hidden="true">
          <span className={styles.bar} style={{ left: 0, width: `${student.riskScore}%` }} />
        </span>
        <b className={styles.points}>{student.riskScore}</b>
      </li>
    </ul>
  );
}
