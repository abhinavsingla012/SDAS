import styles from './FormError.module.css';

export function FormError({ error }) {
  if (!error) return null;
  return (
    <p role="alert" className={styles.error}>
      {error.message}
    </p>
  );
}
