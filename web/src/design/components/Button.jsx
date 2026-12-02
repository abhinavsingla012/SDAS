import { cx } from '../cx.js';
import styles from './Button.module.css';

export function Button({ variant = 'primary', type = 'button', className, ...props }) {
  return <button type={type} className={cx(styles.button, styles[variant], className)} {...props} />;
}
