import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  addCommentRequest,
  DEFAULT_COMMENTS_LIMIT,
  DEFAULT_FEED_LIMIT,
  DEFAULT_FEED_SORT,
  DEFAULT_FEED_TYPE,
  deleteCommentRequest,
  deletePostRequest,
  editPostRequest,
  getCommentsRequest,
  getFeedPostsRequest,
  likePostRequest,
  unlikePostRequest,
} from '../services/postService.js';
import { extractApiError } from '../services/api.js';
import { AuthAlert } from '../components/auth/AuthForm.jsx';
import ThemeSelector from '../components/common/ThemeSelector.jsx';
import FeedToolbar from '../components/posts/FeedToolbar.jsx';
import PostComposer from '../components/posts/PostComposer.jsx';
import PostList from '../components/posts/PostList.jsx';
import styles from './FeedPage.module.css';

const postMatchesType = (post, type) => {
  if (type === 'text') {
    return typeof post?.content === 'string' && post.content.trim().length > 0;
  }
  if (type === 'image') {
    return typeof post?.image?.url === 'string' && post.image.url.trim().length > 0;
  }
  return true;
};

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

  const [sort, setSort] = useState(DEFAULT_FEED_SORT);
  const [type, setType] = useState(DEFAULT_FEED_TYPE);

  const [posts, setPosts] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState('');
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');
  const [feedNotice, setFeedNotice] = useState('');

  const [logoutError, setLogoutError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [pendingLikeIds, setPendingLikeIds] = useState(() => new Set());
  const [likeErrors, setLikeErrors] = useState({});
  const [commentsByPost, setCommentsByPost] = useState({});

  // Monotonic sequence ID guards against stale responses overwriting newer sort/type selections
  const feedRequestIdRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const pendingLikeRef = useRef(new Set());
  const fetchingCommentsRef = useRef(new Set());
  const postsRef = useRef(posts);
  const commentsRef = useRef(commentsByPost);
  const hasMoreRef = useRef(hasMore);

  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);

  useEffect(() => {
    commentsRef.current = commentsByPost;
  }, [commentsByPost]);

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

  const fetchInitialFeed = useCallback(async (activeSort = sort, activeType = type) => {
    const requestId = feedRequestIdRef.current + 1;
    feedRequestIdRef.current = requestId;
    loadingMoreRef.current = false;

    setPosts([]);
    setNextCursor(null);
    setHasMore(false);
    setIsInitialLoading(true);
    setInitialError('');
    setIsLoadingMore(false);
    setLoadMoreError('');
    setLikeErrors({});
    setFeedNotice('');

    try {
      const data = await getFeedPostsRequest({
        limit: DEFAULT_FEED_LIMIT,
        sort: activeSort,
        type: activeType,
      });

      // Discard stale response if user changed sort/type while request was in flight
      if (feedRequestIdRef.current !== requestId) {
        return;
      }

      const fetchedPosts = Array.isArray(data?.posts) ? data.posts : [];
      setPosts(fetchedPosts);
      setHasMore(Boolean(data?.pagination?.hasMore));
      setNextCursor(data?.pagination?.nextCursor || null);
    } catch (error) {
      if (feedRequestIdRef.current !== requestId) {
        return;
      }
      const parsed = extractApiError(error, 'Unable to load the feed. Please try again.');
      setInitialError(parsed.message);
    } finally {
      if (feedRequestIdRef.current === requestId) {
        setIsInitialLoading(false);
      }
    }
  }, [sort, type]);

  useEffect(() => {
    fetchInitialFeed(sort, type);
  }, [fetchInitialFeed, sort, type]);

  const handleSortChange = (nextSort) => {
    if (nextSort === sort) {
      return;
    }
    setSort(nextSort);
  };

  const handleTypeChange = (nextType) => {
    if (nextType === type) {
      return;
    }
    setType(nextType);
  };

  const handleLoadMore = async () => {
    if (!hasMore || !nextCursor || loadingMoreRef.current || isInitialLoading) {
      return;
    }

    const requestId = feedRequestIdRef.current;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    setLoadMoreError('');

    try {
      const data = await getFeedPostsRequest({
        limit: DEFAULT_FEED_LIMIT,
        cursor: nextCursor,
        sort,
        type,
      });

      // Discard stale pagination response if sort/type changed while in flight
      if (feedRequestIdRef.current !== requestId) {
        return;
      }

      const incoming = Array.isArray(data?.posts) ? data.posts : [];
      setPosts((prev) => mergeUniquePosts(prev, incoming));
      setHasMore(Boolean(data?.pagination?.hasMore));
      setNextCursor(data?.pagination?.nextCursor || null);
    } catch (error) {
      if (feedRequestIdRef.current !== requestId) {
        return;
      }
      // Preserve already loaded posts on pagination failure
      const parsed = extractApiError(error, 'Could not load more posts. Please retry.');
      setLoadMoreError(parsed.message);
    } finally {
      if (feedRequestIdRef.current === requestId) {
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
      }
    }
  };

  const handlePostCreated = (newPost) => {
    if (!newPost?._id) {
      return;
    }
    const normalized = {
      ...newPost,
      likeCount: typeof newPost.likeCount === 'number' ? newPost.likeCount : 0,
      isLiked: Boolean(newPost.isLiked),
      commentCount: typeof newPost.commentCount === 'number' ? newPost.commentCount : 0,
    };

    if (!postMatchesType(normalized, type)) {
      const neededFilter = type === 'image' ? 'All posts or Text posts' : 'All posts or Image posts';
      setFeedNotice(`Post published. Switch filter to ${neededFilter} to view it here.`);
      return;
    }

    if (sort === 'newest') {
      setFeedNotice('');
      // Immediately prepend newly created post at the top without duplicates
      setPosts((prev) => [normalized, ...prev.filter((post) => post._id !== normalized._id)]);
      return;
    }

    if (sort === 'oldest') {
      if (!hasMoreRef.current) {
        setFeedNotice('');
        setPosts((prev) => mergeUniquePosts(prev, [normalized]));
      } else {
        setFeedNotice('Post published. It appears at the end of the Oldest feed (or switch to Newest).');
      }
      return;
    }

    // sort === 'popular': new posts start at 0 likes
    if (!hasMoreRef.current) {
      setFeedNotice('');
      setPosts((prev) => mergeUniquePosts(prev, [normalized]));
    } else {
      setFeedNotice('Post published. Switch sort to Newest to view it at the top.');
    }
  };

  const handleToggleLike = async (postId) => {
    if (!postId || pendingLikeRef.current.has(postId)) {
      return;
    }

    const target = postsRef.current.find((post) => post._id === postId);
    if (!target) {
      return;
    }

    const previousState = {
      isLiked: Boolean(target.isLiked),
      likeCount: typeof target.likeCount === 'number' ? target.likeCount : 0,
    };
    const nextIsLiked = !previousState.isLiked;
    const nextLikeCount = Math.max(0, previousState.likeCount + (nextIsLiked ? 1 : -1));

    // Guard against duplicate or contradictory concurrent like/unlike requests
    pendingLikeRef.current.add(postId);
    setPendingLikeIds(new Set(pendingLikeRef.current));
    setLikeErrors((prev) => {
      if (!prev[postId]) return prev;
      const next = { ...prev };
      delete next[postId];
      return next;
    });

    // Immediate optimistic update (single source of truth in FeedPage)
    setPosts((prev) =>
      prev.map((post) =>
        post._id === postId
          ? { ...post, isLiked: nextIsLiked, likeCount: nextLikeCount }
          : post
      )
    );

    try {
      const data = nextIsLiked
        ? await likePostRequest(postId)
        : await unlikePostRequest(postId);

      // Reconcile with authoritative server response
      setPosts((prev) =>
        prev.map((post) =>
          post._id === postId
            ? {
                ...post,
                isLiked: typeof data.isLiked === 'boolean' ? data.isLiked : nextIsLiked,
                likeCount: typeof data.likeCount === 'number' ? data.likeCount : nextLikeCount,
              }
            : post
        )
      );
    } catch (error) {
      // Roll back strictly to previous snapshot on failure
      setPosts((prev) =>
        prev.map((post) =>
          post._id === postId
            ? { ...post, isLiked: previousState.isLiked, likeCount: previousState.likeCount }
            : post
        )
      );
      const parsed = extractApiError(error, 'Could not update like. Please try again.');
      setLikeErrors((prev) => ({ ...prev, [postId]: parsed.message }));
    } finally {
      pendingLikeRef.current.delete(postId);
      setPendingLikeIds(new Set(pendingLikeRef.current));
    }
  };

  const mergeUniqueComments = (existing, incoming) => {
    const seen = new Set(existing.map((c) => c._id));
    const merged = [...existing];
    for (const c of incoming) {
      if (c?._id && !seen.has(c._id)) {
        seen.add(c._id);
        merged.push(c);
      }
    }
    return merged;
  };

  const fetchCommentsPage = async (postId, page = 1) => {
    if (fetchingCommentsRef.current.has(postId)) {
      return;
    }

    fetchingCommentsRef.current.add(postId);
    const isFirstPage = page === 1;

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
      const data = await getCommentsRequest(postId, { page, limit: DEFAULT_COMMENTS_LIMIT });
      const fetched = Array.isArray(data?.comments) ? data.comments : [];
      const hasMoreComments = Boolean(data?.pagination?.hasMore);

      setCommentsByPost((prev) => {
        const current = prev[postId] || { items: [] };
        return {
          ...prev,
          [postId]: {
            ...current,
            items: isFirstPage ? fetched : mergeUniqueComments(current.items, fetched),
            hasLoaded: true,
            page,
            hasMore: hasMoreComments,
            isLoading: false,
            error: '',
            isLoadingMore: false,
            loadMoreError: '',
          },
        };
      });
    } catch (error) {
      const parsed = extractApiError(error, 'Could not load comments. Please try again.');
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
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: { ...prev[postId], isOpen: false },
      }));
      return;
    }

    if (existing?.hasLoaded) {
      // Preserve loaded comments when reopening
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: { ...prev[postId], isOpen: true },
      }));
      return;
    }

    fetchCommentsPage(postId, 1);
  };

  const handleRetryComments = (postId) => {
    fetchCommentsPage(postId, 1);
  };

  const handleLoadMoreComments = (postId) => {
    const existing = commentsRef.current[postId];
    if (!existing || !existing.hasMore) {
      return;
    }
    fetchCommentsPage(postId, (existing.page || 1) + 1);
  };

  const handleAddComment = async (postId, text) => {
    try {
      const data = await addCommentRequest(postId, { text });
      const created = data?.comment;
      if (!created?._id) {
        return { ok: false, error: 'Comment could not be confirmed. Please try again.' };
      }

      setCommentsByPost((prev) => {
        const current = prev[postId] || {
          items: [],
          isOpen: true,
          hasLoaded: true,
          page: 1,
          hasMore: false,
          isLoading: false,
          error: '',
          isLoadingMore: false,
          loadMoreError: '',
        };
        return {
          ...prev,
          [postId]: {
            ...current,
            items: mergeUniqueComments(current.items, [created]),
            hasLoaded: true,
          },
        };
      });

      setPosts((prev) =>
        prev.map((post) =>
          post._id === postId
            ? {
                ...post,
                commentCount:
                  typeof data.commentCount === 'number'
                    ? data.commentCount
                    : (typeof post.commentCount === 'number' ? post.commentCount : 0) + 1,
              }
            : post
        )
      );

      return { ok: true, comment: created };
    } catch (error) {
      const parsed = extractApiError(error, 'Could not add comment. Please try again.');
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
          [postId]: {
            ...current,
            items: current.items.filter((c) => c._id !== commentId),
          },
        };
      });

      setPosts((prev) =>
        prev.map((post) =>
          post._id === postId
            ? {
                ...post,
                commentCount:
                  typeof data.commentCount === 'number'
                    ? data.commentCount
                    : Math.max(0, (typeof post.commentCount === 'number' ? post.commentCount : 1) - 1),
              }
            : post
        )
      );

      return { ok: true };
    } catch (error) {
      const parsed = extractApiError(error, 'Could not delete comment. Please try again.');
      return { ok: false, error: parsed.message };
    }
  };

  const handleEditPost = async (postId, content) => {
    try {
      const data = await editPostRequest(postId, { content });
      const updated = data?.post;
      if (!updated?._id) {
        return { ok: false, error: 'Post update could not be confirmed. Please try again.' };
      }

      setPosts((prev) =>
        prev.map((post) => (post._id === postId ? { ...post, ...updated } : post))
      );
      return { ok: true, post: updated };
    } catch (error) {
      const parsed = extractApiError(error, 'Could not update post. Please try again.');
      return { ok: false, error: parsed.message };
    }
  };

  const handleDeletePost = async (postId) => {
    try {
      await deletePostRequest(postId);
      setPosts((prev) => prev.filter((post) => post._id !== postId));
      setCommentsByPost((prev) => {
        if (!prev[postId]) return prev;
        const next = { ...prev };
        delete next[postId];
        return next;
      });
      setLikeErrors((prev) => {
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
          <Link to="/" className={styles.brand} aria-label="Postearn home">
            <img src="/logo.png" alt="Postearn" className={styles.brandLogo} />
          </Link>

          <nav className={styles.nav} aria-label="Primary navigation">
            <Link to="/search" className={styles.profileLink}>
              Search
            </Link>
            <Link to="/messages" className={styles.profileLink}>
              Messages
            </Link>
            {user?.username ? (
              <Link to={`/profile/${user.username}`} className={styles.profileLink}>
                Profile
              </Link>
            ) : null}
            <ThemeSelector compact />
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

        {feedNotice ? (
          <p className={styles.feedNotice} role="status">
            {feedNotice}
          </p>
        ) : null}

        <FeedToolbar
          sort={sort}
          type={type}
          onSortChange={handleSortChange}
          onTypeChange={handleTypeChange}
        />

        <PostList
          posts={posts}
          currentUserId={user?._id || ''}
          isInitialLoading={isInitialLoading}
          initialError={initialError}
          onRetryInitial={() => fetchInitialFeed(sort, type)}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          loadMoreError={loadMoreError}
          onLoadMore={handleLoadMore}
          pendingLikeIds={pendingLikeIds}
          likeErrors={likeErrors}
          onToggleLike={handleToggleLike}
          commentsByPost={commentsByPost}
          onToggleComments={handleToggleComments}
          onRetryComments={handleRetryComments}
          onLoadMoreComments={handleLoadMoreComments}
          onAddComment={handleAddComment}
          onDeleteComment={handleDeleteComment}
          onEditPost={handleEditPost}
          onDeletePost={handleDeletePost}
        />
      </main>
    </div>
  );
}
