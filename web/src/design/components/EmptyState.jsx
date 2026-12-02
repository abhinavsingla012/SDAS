import { cx } from '../cx.js';
import styles from './EmptyState.module.css';

export function EmptyState({ title, children, tone = 'neutral' }) {
  return (
    <div className={cx(styles.empty, styles[tone])} role={tone === 'error' ? 'alert' : undefined}>
      <p className={styles.title}>{title}</p>
      {children && <div className={styles.body}>{children}</div>}
    </div>
  );
}
