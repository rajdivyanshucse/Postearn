import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { DEFAULT_FEED_LIMIT, getFeedPostsRequest } from '../services/postService.js';
import { extractApiError } from '../services/api.js';
import { AuthAlert } from '../components/auth/AuthForm.jsx';
import PostComposer from '../components/posts/PostComposer.jsx';
import PostList from '../components/posts/PostList.jsx';
import styles from './FeedPage.module.css';

const mergeUniquePosts = (existing, incoming) => {
  const seen = new Set(existing.map((post) => post._id));
  const merged = [...existing];
  for (const post of incoming) {
    if (post?._id && !seen.has(post._id)) {
      seen.add(post._id);
      merged.push(post);
    }
  }
  return merged;
};

export default function FeedPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [posts, setPosts] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState('');
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');

  const [logoutError, setLogoutError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const loadingMoreRef = useRef(false);

  const fetchInitialFeed = useCallback(async () => {
    setIsInitialLoading(true);
    setInitialError('');
    setLoadMoreError('');

    try {
      const data = await getFeedPostsRequest({ limit: DEFAULT_FEED_LIMIT });
      const fetchedPosts = Array.isArray(data?.posts) ? data.posts : [];
      setPosts(fetchedPosts);
      setHasMore(Boolean(data?.pagination?.hasMore));
      setNextCursor(data?.pagination?.nextCursor || null);
    } catch (error) {
      const parsed = extractApiError(error, 'Unable to load the feed. Please try again.');
      setInitialError(parsed.message);
    } finally {
      setIsInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialFeed();
  }, [fetchInitialFeed]);

  const handleLoadMore = async () => {
    if (!hasMore || !nextCursor || loadingMoreRef.current) {
      return;
    }

    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    setLoadMoreError('');

    try {
      const data = await getFeedPostsRequest({
        limit: DEFAULT_FEED_LIMIT,
        cursor: nextCursor,
      });
      const incoming = Array.isArray(data?.posts) ? data.posts : [];
      setPosts((prev) => mergeUniquePosts(prev, incoming));
      setHasMore(Boolean(data?.pagination?.hasMore));
      setNextCursor(data?.pagination?.nextCursor || null);
    } catch (error) {
      // Preserve already loaded posts on pagination failure
      const parsed = extractApiError(error, 'Could not load more posts. Please retry.');
      setLoadMoreError(parsed.message);
    } finally {
      loadingMoreRef.current = false;
      setIsLoadingMore(false);
    }
  };

  const handlePostCreated = (newPost) => {
    if (!newPost?._id) {
      return;
    }
    // Immediately prepend newly created post at the top without duplicates
    setPosts((prev) => [newPost, ...prev.filter((post) => post._id !== newPost._id)]);
  };

  const handleLogout = async () => {
    if (isLoggingOut) {
      return;
    }
    setLogoutError('');
    setIsLoggingOut(true);

    const result = await logout();
    setIsLoggingOut(false);

    if (result.ok) {
      navigate('/login', { replace: true });
      return;
    }

    if (!result.duplicate) {
      setLogoutError(result.error?.message || 'Could not log out. Please try again.');
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link to="/" className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true">
              P
            </span>
            <span>Postearn</span>
          </Link>

          <nav className={styles.nav} aria-label="Primary navigation">
            {user?.username ? (
              <Link to={`/profile/${user.username}`} className={styles.profileLink}>
                Profile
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
          </nav>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.headingRow}>
          <h1 className={styles.heading}>Feed</h1>
          {user?.name ? <span className={styles.greeting}>Signed in as @{user.username}</span> : null}
        </div>

        <AuthAlert variant="error" message={logoutError} />

        <section className={styles.composerCard} aria-label="New post">
          <PostComposer onPostCreated={handlePostCreated} />
        </section>

        <PostList
          posts={posts}
          isInitialLoading={isInitialLoading}
          initialError={initialError}
          onRetryInitial={fetchInitialFeed}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          loadMoreError={loadMoreError}
          onLoadMore={handleLoadMore}
        />
      </main>
    </div>
  );
}
