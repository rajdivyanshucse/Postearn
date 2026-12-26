import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthAlert } from '../components/auth/AuthForm.jsx';
import styles from './FeedPlaceholder.module.css';

export default function FeedPlaceholder() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) {
      return;
    }
    setError('');
    setIsLoggingOut(true);

    const result = await logout();
    setIsLoggingOut(false);

    if (result.ok) {
      navigate('/login', { replace: true });
      return;
    }

    if (!result.duplicate) {
      setError(result.error?.message || 'Could not log out. Please try again.');
    }
  };

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <span className={styles.badge}>Authenticated</span>
        <h1 className={styles.title}>Postearn Feed Placeholder</h1>
        <p className={styles.subtitle}>
          You are signed in. The social feed, posting, likes, comments, and profiles will be built
          in upcoming phases.
        </p>

        {user ? (
          <div className={styles.userBox}>
            <div>
              <strong>{user.name}</strong>
            </div>
            <div className={styles.meta}>@{user.username}</div>
            <div className={styles.meta}>{user.email}</div>
          </div>
        ) : null}

        <AuthAlert variant="error" message={error} />

        {user?.username ? (
          <Link to={`/profile/${user.username}`}>View My Profile</Link>
        ) : null}

        <button
          type="button"
          className={styles.logoutButton}
          onClick={handleLogout}
          disabled={isLoggingOut}
          aria-busy={isLoggingOut}
        >
          {isLoggingOut ? 'Logging out...' : 'Log Out'}
        </button>
      </section>
    </main>
  );
}
