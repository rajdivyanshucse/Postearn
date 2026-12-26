import styles from './LoadingScreen.module.css';

export default function LoadingScreen({ message = 'Checking your session...' }) {
  return (
    <main className={styles.container} role="status" aria-live="polite" aria-busy="true">
      <div className={styles.spinner} aria-hidden="true" />
      <p className={styles.label}>{message}</p>
    </main>
  );
}
