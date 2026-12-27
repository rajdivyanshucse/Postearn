import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  DEFAULT_SEARCH_LIMIT,
  MAX_SEARCH_QUERY_LENGTH,
  searchPostsRequest,
  searchUsersRequest,
} from '../services/searchService.js';
import { followUserRequest, unfollowUserRequest } from '../services/followService.js';
import {
  addCommentRequest,
  DEFAULT_COMMENTS_LIMIT,
  deleteCommentRequest,
  deletePostRequest,
  editPostRequest,
  getCommentsRequest,
  likePostRequest,
  unlikePostRequest,
} from '../services/postService.js';
import { extractApiError } from '../services/api.js';
import ThemeSelector from '../components/common/ThemeSelector.jsx';
import UserResultCard from '../components/search/UserResultCard.jsx';
import PostCard from '../components/posts/PostCard.jsx';
import styles from './SearchPage.module.css';

const mergeUniqueById = (existing, incoming) => {
  const seen = new Set(existing.map((item) => item._id));
  const merged = [...existing];
  for (const item of incoming) {
    if (item?._id && !seen.has(item._id)) {
      seen.add(item._id);
      merged.push(item);
    }
  }
  return merged;
};

const normalizeTab = (raw) => (raw === 'posts' ? 'posts' : 'people');

export default function SearchPage() {
  const { user: currentUser, refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlQuery = searchParams.get('q') || '';
  const activeTab = normalizeTab(searchParams.get('tab'));

  const [inputValue, setInputValue] = useState(urlQuery);
  const [validationError, setValidationError] = useState('');

  const [results, setResults] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');

  const [pendingFollowIds, setPendingFollowIds] = useState(() => new Set());
  const [followErrors, setFollowErrors] = useState({});
  const [pendingLikeIds, setPendingLikeIds] = useState(() => new Set());
  const [likeErrors, setLikeErrors] = useState({});
  const [commentsByPost, setCommentsByPost] = useState({});

  const requestIdRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const pendingFollowRef = useRef(new Set());
  const pendingLikeRef = useRef(new Set());
  const fetchingCommentsRef = useRef(new Set());
  const resultsRef = useRef(results);
  const commentsRef = useRef(commentsByPost);

  useEffect(() => {
    resultsRef.current = results;
  }, [results]);

  useEffect(() => {
    commentsRef.current = commentsByPost;
  }, [commentsByPost]);

  useEffect(() => {
    setInputValue(urlQuery);
  }, [urlQuery]);

  const executeSearch = useCallback(async ({ q, tab, targetPage = 1 }) => {
    const trimmed = q.trim();
    if (!trimmed) {
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const isFirstPage = targetPage === 1;

    if (isFirstPage) {
      loadingMoreRef.current = false;
      setResults([]);
      setPage(1);
      setHasMore(false);
      setIsLoading(true);
      setErrorMessage('');
      setIsLoadingMore(false);
      setLoadMoreError('');
      setFollowErrors({});
      setLikeErrors({});
      setHasSearched(true);
    } else {
      setIsLoadingMore(true);
      setLoadMoreError('');
    }

    try {
      const data =
        tab === 'posts'
          ? await searchPostsRequest({ q: trimmed, page: targetPage, limit: DEFAULT_SEARCH_LIMIT })
          : await searchUsersRequest({ q: trimmed, page: targetPage, limit: DEFAULT_SEARCH_LIMIT });

      // Discard stale response if user changed query or tab while in flight
      if (requestIdRef.current !== requestId) {
        return;
      }

      const incoming = tab === 'posts'
        ? Array.isArray(data?.posts) ? data.posts : []
        : Array.isArray(data?.users) ? data.users : [];

      setResults((prev) => (isFirstPage ? incoming : mergeUniqueById(prev, incoming)));
      setPage(targetPage);
      setHasMore(Boolean(data?.pagination?.hasMore));
    } catch (error) {
      if (requestIdRef.current !== requestId) {
        return;
      }
      const parsed = extractApiError(error, 'Search failed. Please try again.');
      if (isFirstPage) {
        setErrorMessage(parsed.message);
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
  }, []);

  useEffect(() => {
    const trimmed = urlQuery.trim();
    if (!trimmed) {
      requestIdRef.current += 1;
      setResults([]);
      setHasMore(false);
      setPage(1);
      setHasSearched(false);
      setIsLoading(false);
      setErrorMessage('');
      setLoadMoreError('');
      return;
    }

    if (trimmed.length > MAX_SEARCH_QUERY_LENGTH) {
      requestIdRef.current += 1;
      setValidationError(`Search query must be at most ${MAX_SEARCH_QUERY_LENGTH} characters long.`);
      setResults([]);
      setHasSearched(false);
      setIsLoading(false);
      return;
    }

    setValidationError('');
    executeSearch({ q: trimmed, tab: activeTab, targetPage: 1 });
  }, [urlQuery, activeTab, executeSearch]);

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmed = inputValue.trim();

    if (!trimmed) {
      setValidationError('Please enter a keyword to search.');
      return;
    }

    if (trimmed.length > MAX_SEARCH_QUERY_LENGTH) {
      setValidationError(`Search query must be at most ${MAX_SEARCH_QUERY_LENGTH} characters long.`);
      return;
    }

    setValidationError('');
    if (trimmed === urlQuery.trim()) {
      executeSearch({ q: trimmed, tab: activeTab, targetPage: 1 });
      return;
    }

    setSearchParams({ q: trimmed, tab: activeTab });
  };

  const handleClear = () => {
    requestIdRef.current += 1;
    setInputValue('');
    setValidationError('');
    setResults([]);
    setHasMore(false);
    setPage(1);
    setHasSearched(false);
    setErrorMessage('');
    setLoadMoreError('');
    setSearchParams(activeTab === 'posts' ? { tab: 'posts' } : {});
  };

  const handleTabChange = (nextTab) => {
    if (nextTab === activeTab) {
      return;
    }
    const nextParams = { tab: nextTab };
    if (urlQuery.trim()) {
      nextParams.q = urlQuery.trim();
    }
    setSearchParams(nextParams);
  };

  const handleLoadMore = () => {
    if (!hasMore || loadingMoreRef.current || isLoading || !urlQuery.trim()) {
      return;
    }
    loadingMoreRef.current = true;
    executeSearch({ q: urlQuery.trim(), tab: activeTab, targetPage: page + 1 });
  };

  const handleToggleFollow = async (targetUserId) => {
    if (!targetUserId || pendingFollowRef.current.has(targetUserId)) {
      return;
    }
    const target = resultsRef.current.find((u) => u._id === targetUserId);
    if (!target) return;

    const currentlyFollowing = Boolean(target.isFollowing);
    pendingFollowRef.current.add(targetUserId);
    setPendingFollowIds(new Set(pendingFollowRef.current));
    setFollowErrors((prev) => {
      if (!prev[targetUserId]) return prev;
      const next = { ...prev };
      delete next[targetUserId];
      return next;
    });

    try {
      const data = currentlyFollowing
        ? await unfollowUserRequest(targetUserId)
        : await followUserRequest(targetUserId);

      setResults((prev) =>
        prev.map((u) =>
          u._id === targetUserId
            ? {
                ...u,
                isFollowing: typeof data.isFollowing === 'boolean' ? data.isFollowing : !currentlyFollowing,
                followersCount:
                  typeof data.followersCount === 'number' ? data.followersCount : u.followersCount,
              }
            : u
        )
      );
      refreshUser().catch(() => {});
    } catch (error) {
      const parsed = extractApiError(error, 'Could not update follow status.');
      setFollowErrors((prev) => ({ ...prev, [targetUserId]: parsed.message }));
    } finally {
      pendingFollowRef.current.delete(targetUserId);
      setPendingFollowIds(new Set(pendingFollowRef.current));
    }
  };

  const handleToggleLike = async (postId) => {
    if (!postId || pendingLikeRef.current.has(postId)) return;
    const target = resultsRef.current.find((p) => p._id === postId);
    if (!target) return;

    const prevLike = {
      isLiked: Boolean(target.isLiked),
      likeCount: typeof target.likeCount === 'number' ? target.likeCount : 0,
    };
    const nextIsLiked = !prevLike.isLiked;
    const nextLikeCount = Math.max(0, prevLike.likeCount + (nextIsLiked ? 1 : -1));

    pendingLikeRef.current.add(postId);
    setPendingLikeIds(new Set(pendingLikeRef.current));
    setLikeErrors((prev) => {
      if (!prev[postId]) return prev;
      const next = { ...prev };
      delete next[postId];
      return next;
    });

    setResults((prev) =>
      prev.map((p) =>
        p._id === postId ? { ...p, isLiked: nextIsLiked, likeCount: nextLikeCount } : p
      )
    );

    try {
      const data = nextIsLiked ? await likePostRequest(postId) : await unlikePostRequest(postId);
      setResults((prev) =>
        prev.map((p) =>
          p._id === postId
            ? {
                ...p,
                isLiked: typeof data.isLiked === 'boolean' ? data.isLiked : nextIsLiked,
                likeCount: typeof data.likeCount === 'number' ? data.likeCount : nextLikeCount,
              }
            : p
        )
      );
    } catch (error) {
      setResults((prev) =>
        prev.map((p) =>
          p._id === postId ? { ...p, isLiked: prevLike.isLiked, likeCount: prevLike.likeCount } : p
        )
      );
      const parsed = extractApiError(error, 'Could not update like. Please try again.');
      setLikeErrors((prev) => ({ ...prev, [postId]: parsed.message }));
    } finally {
      pendingLikeRef.current.delete(postId);
      setPendingLikeIds(new Set(pendingLikeRef.current));
    }
  };

  const fetchCommentsPage = async (postId, targetPage = 1) => {
    if (fetchingCommentsRef.current.has(postId)) return;
    fetchingCommentsRef.current.add(postId);
    const isFirstPage = targetPage === 1;

    setCommentsByPost((prev) => ({
      ...prev,
      [postId]: {
        items: prev[postId]?.items || [],
        hasLoaded: prev[postId]?.hasLoaded || false,
        page: prev[postId]?.page || 1,
        hasMore: prev[postId]?.hasMore || false,
        isOpen: true,
        isLoading: isFirstPage,
        error: isFirstPage ? '' : prev[postId]?.error || '',
        isLoadingMore: !isFirstPage,
        loadMoreError: '',
      },
    }));

    try {
      const data = await getCommentsRequest(postId, { page: targetPage, limit: DEFAULT_COMMENTS_LIMIT });
      const fetched = Array.isArray(data?.comments) ? data.comments : [];
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: {
          ...prev[postId],
          items: isFirstPage ? fetched : mergeUniqueById(prev[postId]?.items || [], fetched),
          hasLoaded: true,
          page: targetPage,
          hasMore: Boolean(data?.pagination?.hasMore),
          isLoading: false,
          error: '',
          isLoadingMore: false,
          loadMoreError: '',
        },
      }));
    } catch (error) {
      const parsed = extractApiError(error, 'Could not load comments.');
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: {
          ...prev[postId],
          isLoading: false,
          error: isFirstPage ? parsed.message : prev[postId]?.error || '',
          isLoadingMore: false,
          loadMoreError: !isFirstPage ? parsed.message : '',
        },
      }));
    } finally {
      fetchingCommentsRef.current.delete(postId);
    }
  };

  const handleToggleComments = (postId) => {
    const existing = commentsRef.current[postId];
    if (existing?.isOpen) {
      setCommentsByPost((prev) => ({ ...prev, [postId]: { ...prev[postId], isOpen: false } }));
      return;
    }
    if (existing?.hasLoaded) {
      setCommentsByPost((prev) => ({ ...prev, [postId]: { ...prev[postId], isOpen: true } }));
      return;
    }
    fetchCommentsPage(postId, 1);
  };

  const handleAddComment = async (postId, text) => {
    try {
      const data = await addCommentRequest(postId, { text });
      const created = data?.comment;
      if (!created?._id) {
        return { ok: false, error: 'Comment could not be confirmed.' };
      }
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: {
          ...(prev[postId] || { isOpen: true, hasLoaded: true, page: 1, hasMore: false, isLoading: false, error: '', isLoadingMore: false, loadMoreError: '', items: [] }),
          items: mergeUniqueById(prev[postId]?.items || [], [created]),
          hasLoaded: true,
        },
      }));
      setResults((prev) =>
        prev.map((p) =>
          p._id === postId
            ? {
                ...p,
                commentCount:
                  typeof data.commentCount === 'number'
                    ? data.commentCount
                    : (typeof p.commentCount === 'number' ? p.commentCount : 0) + 1,
              }
            : p
        )
      );
      return { ok: true, comment: created };
    } catch (error) {
      const parsed = extractApiError(error, 'Could not add comment.');
      return { ok: false, error: parsed.message };
    }
  };

  const handleDeleteComment = async (postId, commentId) => {
    try {
      const data = await deleteCommentRequest(postId, commentId);
      setCommentsByPost((prev) => {
        const current = prev[postId];
        if (!current) return prev;
        return {
          ...prev,
          [postId]: { ...current, items: current.items.filter((c) => c._id !== commentId) },
        };
      });
      setResults((prev) =>
        prev.map((p) =>
          p._id === postId
            ? {
                ...p,
                commentCount:
                  typeof data.commentCount === 'number'
                    ? data.commentCount
                    : Math.max(0, (typeof p.commentCount === 'number' ? p.commentCount : 1) - 1),
              }
            : p
        )
      );
      return { ok: true };
    } catch (error) {
      const parsed = extractApiError(error, 'Could not delete comment.');
      return { ok: false, error: parsed.message };
    }
  };

  const handleEditPost = async (postId, content) => {
    try {
      const data = await editPostRequest(postId, { content });
      const updated = data?.post;
      if (!updated?._id) {
        return { ok: false, error: 'Post update could not be confirmed.' };
      }
      setResults((prev) => prev.map((p) => (p._id === postId ? { ...p, ...updated } : p)));
      return { ok: true, post: updated };
    } catch (error) {
      const parsed = extractApiError(error, 'Could not update post. Please try again.');
      return { ok: false, error: parsed.message };
    }
  };

  const handleDeletePost = async (postId) => {
    try {
      await deletePostRequest(postId);
      setResults((prev) => prev.filter((p) => p._id !== postId));
      setCommentsByPost((prev) => {
        if (!prev[postId]) return prev;
        const next = { ...prev };
        delete next[postId];
        return next;
      });
      return { ok: true };
    } catch (error) {
      const parsed = extractApiError(error, 'Could not delete post. Please try again.');
      return { ok: false, error: parsed.message };
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link to="/" className={styles.brand} aria-label="Postearn home">
            <img src="/logo.png" alt="Postearn" className={styles.brandLogo} />
          </Link>

          <nav className={styles.nav} aria-label="Primary navigation">
            <Link to="/" className={styles.navLink}>
              Feed
            </Link>
            <Link to="/messages" className={styles.navLink}>
              Messages
            </Link>
            {currentUser?.username ? (
              <Link to={`/profile/${currentUser.username}`} className={styles.navLink}>
                Profile
              </Link>
            ) : null}
            <ThemeSelector compact />
          </nav>
        </div>
      </header>

      <main className={styles.main}>
        <h1 className={styles.heading}>Search</h1>

        <form className={styles.searchForm} onSubmit={handleSubmit} noValidate>
          <label htmlFor="search-query-input" className={styles.srOnly}>
            Search people or posts
          </label>
          <input
            id="search-query-input"
            type="search"
            className={styles.searchInput}
            placeholder={activeTab === 'people' ? 'Search by name or username...' : 'Search post text...'}
            value={inputValue}
            onChange={(event) => {
              setInputValue(event.target.value);
              if (validationError) setValidationError('');
            }}
          />
          {inputValue ? (
            <button type="button" className={styles.clearButton} onClick={handleClear}>
              Clear
            </button>
          ) : null}
          <button type="submit" className={styles.searchButton}>
            Search
          </button>
        </form>

        {validationError ? (
          <p className={styles.validationError} role="alert">
            {validationError}
          </p>
        ) : null}

        <div className={styles.tabs} role="tablist" aria-label="Search categories">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'people'}
            className={`${styles.tab} ${activeTab === 'people' ? styles.activeTab : ''}`}
            onClick={() => handleTabChange('people')}
          >
            People
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'posts'}
            className={`${styles.tab} ${activeTab === 'posts' ? styles.activeTab : ''}`}
            onClick={() => handleTabChange('posts')}
          >
            Posts
          </button>
        </div>

        <section aria-live="polite">
          {isLoading ? (
            <p className={styles.stateText} role="status">
              Searching {activeTab}...
            </p>
          ) : errorMessage ? (
            <div className={styles.stateCard} role="alert">
              <p className={styles.errorText}>{errorMessage}</p>
              <button
                type="button"
                className={styles.retryButton}
                onClick={() => executeSearch({ q: urlQuery.trim(), tab: activeTab, targetPage: 1 })}
              >
                Retry
              </button>
            </div>
          ) : !hasSearched ? (
            <div className={styles.stateCard}>
              <p className={styles.stateText}>
                Enter a keyword above to search for people or posts.
              </p>
            </div>
          ) : results.length === 0 ? (
            <div className={styles.stateCard}>
              <p className={styles.stateTitle}>No {activeTab} found</p>
              <p className={styles.stateText}>
                No {activeTab} matched &ldquo;{urlQuery.trim()}&rdquo;.
              </p>
            </div>
          ) : (
            <div className={styles.resultsList}>
              {activeTab === 'people'
                ? results.map((person) => (
                    <UserResultCard
                      key={person._id}
                      user={person}
                      isFollowPending={pendingFollowIds.has(person._id)}
                      followError={followErrors[person._id] || ''}
                      onToggleFollow={handleToggleFollow}
                    />
                  ))
                : results.map((post) => (
                    <PostCard
                      key={post._id}
                      post={post}
                      currentUserId={currentUser?._id || ''}
                      isLikePending={pendingLikeIds.has(post._id)}
                      likeError={likeErrors[post._id] || ''}
                      onToggleLike={handleToggleLike}
                      commentState={commentsByPost[post._id]}
                      onToggleComments={handleToggleComments}
                      onRetryComments={(id) => fetchCommentsPage(id, 1)}
                      onLoadMoreComments={(id) => {
                        const existing = commentsRef.current[id];
                        if (existing?.hasMore) fetchCommentsPage(id, (existing.page || 1) + 1);
                      }}
                      onAddComment={handleAddComment}
                      onDeleteComment={handleDeleteComment}
                      onEditPost={handleEditPost}
                      onDeletePost={handleDeletePost}
                    />
                  ))}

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
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
