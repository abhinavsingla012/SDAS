import { plotPoints } from './sparkline.js';
import styles from './Sparkline.module.css';

export function Sparkline({ values, level, width = 84, height = 24 }) {
  if (values.length < 2) return <span className={styles.none}>—</span>;

  const { points } = plotPoints(values, { width, height });
  const [x, y] = points.at(-1);

  return (
    <svg width={width} height={height} className={styles.spark} aria-hidden="true">
      <polyline points={points.join(' ')} className={styles.line} />
      <circle cx={x} cy={y} r="3" className={styles[level]} />
    </svg>
  );
}
