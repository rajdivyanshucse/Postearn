import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthAlert } from '../components/auth/AuthForm.jsx';
import PostComposer from '../components/posts/PostComposer.jsx';
import styles from './FeedPlaceholder.module.css';

const formatTimestamp = (value) => {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export default function FeedPlaceholder() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [recentPosts, setRecentPosts] = useState([]);
  const [error, setError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handlePostCreated = (newPost) => {
    setRecentPosts((prev) => [newPost, ...prev]);
  };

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
      <div className={styles.container}>
        <section className={styles.card}>
          <div className={styles.headerRow}>
            <div>
              <span className={styles.badge}>Authenticated</span>
              <h1 className={styles.title}>Postearn Feed Placeholder</h1>
            </div>
            <div className={styles.actions}>
              {user?.username ? (
                <Link to={`/profile/${user.username}`} className={styles.profileLink}>
                  View My Profile
                </Link>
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
            </div>
          </div>

          <p className={styles.subtitle}>
            Share a text update, an image, or both. The full public feed will be added in Phase 10.
          </p>

          {user ? (
            <div className={styles.userBar}>
              <div>
                <strong>{user.name}</strong> <span className={styles.meta}>@{user.username}</span>
              </div>
              <span className={styles.meta}>{user.email}</span>
            </div>
          ) : null}

          <AuthAlert variant="error" message={error} />

          <PostComposer onPostCreated={handlePostCreated} />
        </section>

        {recentPosts.length > 0 ? (
          <section className={styles.card} aria-label="Recently created posts">
            <h2 className={styles.sectionTitle}>Recently created</h2>
            <div className={styles.recentList}>
              {recentPosts.map((post) => (
                <article key={post._id} className={styles.recentPost}>
                  <header className={styles.recentHeader}>
                    <div>
                      <span className={styles.recentAuthor}>{post.author?.name}</span>{' '}
                      <span className={styles.recentHandle}>@{post.author?.username}</span>
                    </div>
                    <span className={styles.meta}>{formatTimestamp(post.createdAt)}</span>
                  </header>
                  {post.content ? <p className={styles.recentContent}>{post.content}</p> : null}
                  {post.image?.url ? (
                    <img
                      src={post.image.url}
                      alt={post.content ? 'Attached post image' : `Post image by ${post.author?.name || 'user'}`}
                      className={styles.recentImage}
                    />
                  ) : null}
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}
