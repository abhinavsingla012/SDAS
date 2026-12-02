import styles from './Table.module.css';

export function Table({ children, ...props }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table} {...props}>
        {children}
      </table>
    </div>
  );
}
