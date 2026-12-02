import styles from './StatTile.module.css';

export function StatTile({ label, value, detail }) {
  return (
    <div className={styles.tile}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{value}</dd>
      {detail && <dd className={styles.detail}>{detail}</dd>}
    </div>
  );
}

export function StatRow({ children }) {
  return <dl className={styles.row}>{children}</dl>;
}
