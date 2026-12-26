import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DEFAULT_FOLLOW_LIST_LIMIT,
  getFollowersRequest,
  getFollowingRequest,
} from '../../services/followService.js';
import { extractApiError } from '../../services/api.js';
import { getInitials } from '../../utils/profileValidation.js';
import styles from './FollowListModal.module.css';

const mergeUniqueUsers = (existing, incoming) => {
  const seen = new Set(existing.map((u) => u._id));
  const merged = [...existing];
  for (const user of incoming) {
    if (user?._id && !seen.has(user._id)) {
      seen.add(user._id);
      merged.push(user);
    }
  }
  return merged;
};

function FollowUserRow({ user, onNavigate }) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const avatarUrl = user?.profileImage?.url && !avatarFailed ? user.profileImage.url : '';

  return (
    <li className={styles.row}>
      <Link to={`/profile/${user.username}`} className={styles.userLink} onClick={onNavigate}>
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={`${user.name}'s avatar`}
            className={styles.avatar}
            onError={() => setAvatarFailed(true)}
          />
        ) : (
          <span className={styles.avatarFallback} aria-hidden="true">
            {getInitials(user.name)}
          </span>
        )}
        <span className={styles.meta}>
          <span className={styles.name}>{user.name}</span>
          <span className={styles.handle}>@{user.username}</span>
        </span>
      </Link>
    </li>
  );
}

export default function FollowListModal({ userId, profileName, listType, onClose }) {
  const [users, setUsers] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');

  const loadingMoreRef = useRef(false);
  const requestIdRef = useRef(0);

  const isFollowers = listType === 'followers';
  const title = isFollowers ? 'Followers' : 'Following';
  const emptyText = isFollowers
    ? 'No followers yet.'
    : 'Not following anyone yet.';

  const fetchPage = useCallback(
    async (targetPage = 1) => {
      if (!userId) return;
      const isFirstPage = targetPage === 1;
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;

      if (isFirstPage) {
        setIsLoading(true);
        setError('');
        setLoadMoreError('');
        setUsers([]);
      } else {
        setIsLoadingMore(true);
        setLoadMoreError('');
      }

      try {
        const fetcher = isFollowers ? getFollowersRequest : getFollowingRequest;
        const data = await fetcher(userId, { page: targetPage, limit: DEFAULT_FOLLOW_LIST_LIMIT });
        if (requestIdRef.current !== requestId) return;

        const incoming = Array.isArray(data?.users) ? data.users : [];
        setUsers((prev) => (isFirstPage ? incoming : mergeUniqueUsers(prev, incoming)));
        setPage(targetPage);
        setHasMore(Boolean(data?.pagination?.hasMore));
      } catch (err) {
        if (requestIdRef.current !== requestId) return;
        const parsed = extractApiError(err, `Could not load ${title.toLowerCase()}. Please try again.`);
        if (isFirstPage) {
          setError(parsed.message);
        } else {
          setLoadMoreError(parsed.message);
        }
      } finally {
        if (requestIdRef.current === requestId) {
          setIsLoading(false);
          setIsLoadingMore(false);
          loadingMoreRef.current = false;
        }
      }
    },
    [userId, isFollowers, title]
  );

  useEffect(() => {
    fetchPage(1);
  }, [fetchPage]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleLoadMore = () => {
    if (!hasMore || loadingMoreRef.current || isLoading) return;
    loadingMoreRef.current = true;
    fetchPage(page + 1);
  };

  return (
    <div
      className={styles.backdrop}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="follow-list-modal-title"
      >
        <div className={styles.header}>
          <div>
            <h2 id="follow-list-modal-title" className={styles.title}>
              {title}
            </h2>
            {profileName ? <p className={styles.subtitle}>{profileName}</p> : null}
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label={`Close ${title.toLowerCase()} list`}
          >
            Close
          </button>
        </div>

        <div className={styles.body}>
          {isLoading ? (
            <p className={styles.stateText} role="status">
              Loading {title.toLowerCase()}...
            </p>
          ) : error ? (
            <div className={styles.errorState} role="alert">
              <p className={styles.errorText}>{error}</p>
              <button type="button" className={styles.retryButton} onClick={() => fetchPage(1)}>
                Retry
              </button>
            </div>
          ) : users.length === 0 ? (
            <p className={styles.stateText}>{emptyText}</p>
          ) : (
            <>
              <ul className={styles.list}>
                {users.map((u) => (
                  <FollowUserRow key={u._id} user={u} onNavigate={onClose} />
                ))}
              </ul>

              {loadMoreError ? (
                <div className={styles.loadMoreError} role="alert">
                  <span>{loadMoreError}</span>
                  <button type="button" className={styles.inlineRetry} onClick={handleLoadMore}>
                    Retry
                  </button>
                </div>
              ) : null}

              {hasMore ? (
                <button
                  type="button"
                  className={styles.loadMoreButton}
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                >
                  {isLoadingMore ? 'Loading...' : 'Load More'}
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
