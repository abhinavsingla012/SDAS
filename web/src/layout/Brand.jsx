import { Link } from 'react-router';
import styles from './Brand.module.css';

export function Brand({ to = '/' }) {
  return (
    <Link to={to} className={styles.brand}>
      <span className={styles.mark} aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M4 5h16M4 12h16M4 19h10" />
        </svg>
      </span>
      <span className={styles.name}>SDAS</span>
    </Link>
  );
}
