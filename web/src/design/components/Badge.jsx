import { cx } from '../cx.js';
import styles from './Badge.module.css';

export function Badge({ tone = 'neutral', className, ...props }) {
  return <span className={cx(styles.badge, styles[tone], className)} {...props} />;
}

const RISK_LABELS = { high: 'High risk', medium: 'Medium risk', low: 'Low risk' };

export function RiskBadge({ level }) {
  return <Badge tone={level}>{RISK_LABELS[level] ?? level}</Badge>;
}
