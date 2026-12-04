import { Link } from 'react-router';
import styles from './Brand.module.css';

export function Brand({ to = '/' }) {
  return (
    <Link to={to} className={styles.brand}>
      <span className={styles.mark} aria-hidden="true" />
      <span className={styles.name}>SDAS</span>
    </Link>
  );
}
