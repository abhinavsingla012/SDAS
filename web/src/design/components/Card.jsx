import { cx } from '../cx.js';
import styles from './Card.module.css';

export function Card({ as: Element = 'section', className, ...props }) {
  return <Element className={cx(styles.card, className)} {...props} />;
}
