import { useId } from 'react';
import { cx } from '../cx.js';
import styles from './Field.module.css';

export function Field({ label, as: Control = 'input', hideLabel = false, className, ...controlProps }) {
  const id = useId();
  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={id} className={hideLabel ? 'visually-hidden' : styles.label}>
        {label}
      </label>
      <Control id={id} className={cx(styles.control, styles[Control])} {...controlProps} />
    </div>
  );
}
