import { cx } from '../cx.js';
import styles from './Button.module.css';

export function Button({ as: Component = 'button', variant = 'primary', className, ...props }) {
  const buttonProps = Component === 'button' ? { type: 'button', ...props } : props;
  return <Component className={cx(styles.button, styles[variant], className)} {...buttonProps} />;
}
