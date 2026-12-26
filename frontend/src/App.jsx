import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import styles from './App.module.css';

function SetupPlaceholder() {
  return (
    <main className={styles.wrapper}>
      <section className={styles.card}>
        <h1 className={styles.title}>Postearn</h1>
        <p className={styles.subtitle}>
          Phase 3 foundation is running. Application features and screens will be built in upcoming
          phases.
        </p>
        <div className={styles.status}>
          Stack: React + Vite (JSX) &bull; React Router &bull; Axios &bull; CSS Modules
        </div>
      </section>
    </main>
  );
}

function NotFoundPlaceholder() {
  return (
    <main className={styles.wrapper}>
      <section className={styles.card}>
        <h1 className={styles.title}>404</h1>
        <p className={styles.subtitle}>Route not found.</p>
        <p className={styles.status}>
          <Link to="/">Return home</Link>
        </p>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<SetupPlaceholder />} />
        <Route path="*" element={<NotFoundPlaceholder />} />
      </Routes>
    </BrowserRouter>
  );
}
