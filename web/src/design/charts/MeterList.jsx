import styles from './MeterList.module.css';

export function MeterList({ rows }) {
  return (
    <ul className={styles.list}>
      {rows.map((row) => (
        <li key={row.key} className={styles.row}>
          <span className={styles.label}>{row.label}</span>
          <span className={styles.track} aria-hidden="true">
            <span className={styles.fill} style={{ width: `${row.share}%` }} />
          </span>
          <span className={styles.figure}>
            {row.share}% <span className={styles.count}>({row.count})</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
