import { useId } from 'react';
import styles from './Field.module.css';

export function Field({ label, ...inputProps }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input id={id} className={styles.input} {...inputProps} />
    </div>
  );
}
