import { dismissToast, useToasts } from '../toast.js';
import { cx } from '../cx.js';
import styles from './Toaster.module.css';

export function Toaster() {
  const toasts = useToasts();

  return (
    <section className={styles.region} aria-live="polite" aria-label="Alerts">
      {toasts.map((item) => (
        <div key={item.id} className={cx(styles.toast, styles[item.tone])}>
          <div>
            <p className={styles.title}>{item.title}</p>
            {item.message && <p className={styles.message}>{item.message}</p>}
          </div>
          <button type="button" className={styles.close} onClick={() => dismissToast(item.id)} aria-label="Dismiss">
            ×
          </button>
        </div>
      ))}
    </section>
  );
}
