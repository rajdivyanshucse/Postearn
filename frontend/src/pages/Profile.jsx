import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getProfileByUsername } from '../services/profileService.js';
import { followUserRequest, unfollowUserRequest } from '../services/followService.js';
import { createOrGetConversationRequest } from '../services/messageService.js';
import {
  addCommentRequest,
  DEFAULT_COMMENTS_LIMIT,
  DEFAULT_FEED_LIMIT,
  deleteCommentRequest,
  deletePostRequest,
  editPostRequest,
  getCommentsRequest,
  getUserPostsRequest,
  likePostRequest,
  unlikePostRequest,
} from '../services/postService.js';
import { extractApiError } from '../services/api.js';
import { formatJoinedDate, getInitials } from '../utils/profileValidation.js';
import LoadingScreen from '../components/common/LoadingScreen.jsx';
import ThemeSelector from '../components/common/ThemeSelector.jsx';
import FollowListModal from '../components/profile/FollowListModal.jsx';
import PostList from '../components/posts/PostList.jsx';
import styles from './Profile.module.css';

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

export default function Profile() {
  const { username } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user: currentUser, refreshUser } = useAuth();

  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'not_found' | 'error'
  const [errorMessage, setErrorMessage] = useState('');
  const [imageError, setImageError] = useState(false);

  const [isFollowPending, setIsFollowPending] = useState(false);
  const [followError, setFollowError] = useState('');
  const [isStartingMessage, setIsStartingMessage] = useState(false);
  const [activeListModal, setActiveListModal] = useState(null);

  const [posts, setPosts] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [isPostsLoading, setIsPostsLoading] = useState(false);
  const [postsError, setPostsError] = useState('');
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');

  const [pendingLikeIds, setPendingLikeIds] = useState(() => new Set());
  const [likeErrors, setLikeErrors] = useState({});
  const [commentsByPost, setCommentsByPost] = useState({});

  const followPendingRef = useRef(false);
  const messagePendingRef = useRef(false);
  const postsRequestIdRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const pendingLikeRef = useRef(new Set());
  const fetchingCommentsRef = useRef(new Set());
  const postsRef = useRef(posts);
  const commentsRef = useRef(commentsByPost);

  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);

  useEffect(() => {
    commentsRef.current = commentsByPost;
  }, [commentsByPost]);

  const successMessage = location.state?.profileUpdatedMessage || '';

  const loadUserPosts = useCallback(async (userId) => {
    if (!userId) return;
    const requestId = postsRequestIdRef.current + 1;
    postsRequestIdRef.current = requestId;
    loadingMoreRef.current = false;

    setPosts([]);
    setNextCursor(null);
    setHasMore(false);
    setIsPostsLoading(true);
    setPostsError('');
    setIsLoadingMore(false);
    setLoadMoreError('');
    setLikeErrors({});
    setCommentsByPost({});

    try {
      const data = await getUserPostsRequest(userId, { limit: DEFAULT_FEED_LIMIT });
      if (postsRequestIdRef.current !== requestId) return;
      setPosts(Array.isArray(data?.posts) ? data.posts : []);
      setHasMore(Boolean(data?.pagination?.hasMore));
      setNextCursor(data?.pagination?.nextCursor || null);
    } catch (error) {
      if (postsRequestIdRef.current !== requestId) return;
      setPostsError(extractApiError(error, 'Could not load posts.').message);
    } finally {
      if (postsRequestIdRef.current === requestId) {
        setIsPostsLoading(false);
      }
    }
  }, []);

  const loadProfile = useCallback(async () => {
    if (!username) {
      setStatus('not_found');
      return;
    }

    setStatus('loading');
    setErrorMessage('');
    setImageError(false);
    setFollowError('');
    setActiveListModal(null);

    try {
      const data = await getProfileByUsername(username);
      if (!data.user) {
        setProfile(null);
        setStatus('not_found');
        return;
      }
      setProfile(data.user);
      setStatus('ready');
      loadUserPosts(data.user._id);
    } catch (error) {
      const parsed = extractApiError(error, 'Could not load profile.');
      setProfile(null);
      if (parsed.status === 404) {
        setStatus('not_found');
      } else {
        setErrorMessage(parsed.message);
        setStatus('error');
      }
    }
  }, [username, loadUserPosts]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleLoadMorePosts = async () => {
    if (!profile?._id || !hasMore || !nextCursor || loadingMoreRef.current || isPostsLoading) {
      return;
    }
    const requestId = postsRequestIdRef.current;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    setLoadMoreError('');

    try {
      const data = await getUserPostsRequest(profile._id, {
        limit: DEFAULT_FEED_LIMIT,
        cursor: nextCursor,
      });
      if (postsRequestIdRef.current !== requestId) return;
      const incoming = Array.isArray(data?.posts) ? data.posts : [];
      setPosts((prev) => mergeUniqueById(prev, incoming));
      setHasMore(Boolean(data?.pagination?.hasMore));
      setNextCursor(data?.pagination?.nextCursor || null);
    } catch (error) {
      if (postsRequestIdRef.current !== requestId) return;
      setLoadMoreError(extractApiError(error, 'Could not load more posts. Please retry.').message);
    } finally {
      if (postsRequestIdRef.current === requestId) {
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
      }
    }
  };

  const handleToggleLike = async (postId) => {
    if (!postId || pendingLikeRef.current.has(postId)) return;
    const target = postsRef.current.find((p) => p._id === postId);
    if (!target) return;

    const prevLike = {
      isLiked: Boolean(target.isLiked),
      likeCount: typeof target.likeCount === 'number' ? target.likeCount : 0,
    };
    const nextIsLiked = !prevLike.isLiked;
    const nextCount = Math.max(0, prevLike.likeCount + (nextIsLiked ? 1 : -1));

    pendingLikeRef.current.add(postId);
    setPendingLikeIds(new Set(pendingLikeRef.current));
    setLikeErrors((prev) => {
      if (!prev[postId]) return prev;
      const next = { ...prev };
      delete next[postId];
      return next;
    });

    setPosts((prev) =>
      prev.map((p) => (p._id === postId ? { ...p, isLiked: nextIsLiked, likeCount: nextCount } : p))
    );

    try {
      const data = nextIsLiked ? await likePostRequest(postId) : await unlikePostRequest(postId);
      setPosts((prev) =>
        prev.map((p) =>
          p._id === postId
            ? {
                ...p,
                isLiked: typeof data.isLiked === 'boolean' ? data.isLiked : nextIsLiked,
                likeCount: typeof data.likeCount === 'number' ? data.likeCount : nextCount,
              }
            : p
        )
      );
    } catch (error) {
      setPosts((prev) =>
        prev.map((p) => (p._id === postId ? { ...p, ...prevLike } : p))
      );
      setLikeErrors((prev) => ({
        ...prev,
        [postId]: extractApiError(error, 'Could not update like. Please try again.').message,
      }));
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
      const msg = extractApiError(error, 'Could not load comments.').message;
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: {
          ...prev[postId],
          isLoading: false,
          error: isFirstPage ? msg : prev[postId]?.error || '',
          isLoadingMore: false,
          loadMoreError: !isFirstPage ? msg : '',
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
      if (!data?.comment?._id) return { ok: false, error: 'Comment could not be confirmed.' };
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: {
          ...(prev[postId] || { isOpen: true, hasLoaded: true, page: 1, hasMore: false, isLoading: false, error: '', isLoadingMore: false, loadMoreError: '', items: [] }),
          items: mergeUniqueById(prev[postId]?.items || [], [data.comment]),
          hasLoaded: true,
        },
      }));
      setPosts((prev) =>
        prev.map((p) =>
          p._id === postId
            ? { ...p, commentCount: typeof data.commentCount === 'number' ? data.commentCount : (p.commentCount || 0) + 1 }
            : p
        )
      );
      return { ok: true, comment: data.comment };
    } catch (error) {
      return { ok: false, error: extractApiError(error, 'Could not add comment.').message };
    }
  };

  const handleDeleteComment = async (postId, commentId) => {
    try {
      const data = await deleteCommentRequest(postId, commentId);
      setCommentsByPost((prev) => {
        const current = prev[postId];
        if (!current) return prev;
        return { ...prev, [postId]: { ...current, items: current.items.filter((c) => c._id !== commentId) } };
      });
      setPosts((prev) =>
        prev.map((p) =>
          p._id === postId
            ? { ...p, commentCount: typeof data.commentCount === 'number' ? data.commentCount : Math.max(0, (p.commentCount || 1) - 1) }
            : p
        )
      );
      return { ok: true };
    } catch (error) {
      return { ok: false, error: extractApiError(error, 'Could not delete comment.').message };
    }
  };

  const handleEditPost = async (postId, content) => {
    try {
      const data = await editPostRequest(postId, { content });
      if (!data?.post?._id) return { ok: false, error: 'Post update could not be confirmed.' };
      setPosts((prev) => prev.map((p) => (p._id === postId ? { ...p, ...data.post } : p)));
      return { ok: true, post: data.post };
    } catch (error) {
      return { ok: false, error: extractApiError(error, 'Could not update post.').message };
    }
  };

  const handleDeletePost = async (postId) => {
    try {
      await deletePostRequest(postId);
      setPosts((prev) => prev.filter((p) => p._id !== postId));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: extractApiError(error, 'Could not delete post.').message };
    }
  };

  if (status === 'loading') {
    return <LoadingScreen message="Loading profile..." />;
  }

  if (status === 'not_found') {
    return (
      <main className={styles.page}>
        <div className={styles.container}>
          <section className={styles.stateCard}>
            <h1 className={styles.name}>User not found</h1>
            <p className={styles.placeholderText}>
              No account exists for @{username}. It may have been renamed or removed.
            </p>
            <Link to="/" className={styles.primaryLink}>
              Back to Home
            </Link>
          </section>
        </div>
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className={styles.page}>
        <div className={styles.container}>
          <section className={styles.stateCard} role="alert">
            <h1 className={styles.name}>Unable to load profile</h1>
            <p className={styles.placeholderText}>{errorMessage}</p>
            <button type="button" className={styles.retryButton} onClick={loadProfile}>
              Try Again
            </button>
          </section>
        </div>
      </main>
    );
  }

  const isOwnProfile = Boolean(currentUser?._id && profile?._id && currentUser._id === profile._id);
  const isFollowing = Boolean(profile?.isFollowing);
  const avatarUrl = profile.profileImage?.url && !imageError ? profile.profileImage.url : '';
  const joinedLabel = formatJoinedDate(profile.createdAt);

  const handleToggleFollow = async () => {
    if (!profile?._id || isOwnProfile || followPendingRef.current) {
      return;
    }

    followPendingRef.current = true;
    setIsFollowPending(true);
    setFollowError('');

    try {
      const data = isFollowing
        ? await unfollowUserRequest(profile._id)
        : await followUserRequest(profile._id);

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowing: typeof data.isFollowing === 'boolean' ? data.isFollowing : !isFollowing,
              followersCount:
                typeof data.followersCount === 'number' ? data.followersCount : prev.followersCount,
            }
          : prev
      );

      refreshUser().catch(() => {});
    } catch (error) {
      const parsed = extractApiError(error, 'Could not update follow status. Please try again.');
      setFollowError(parsed.message);
    } finally {
      followPendingRef.current = false;
      setIsFollowPending(false);
    }
  };

  const handleStartMessage = async () => {
    if (!profile?._id || isOwnProfile || messagePendingRef.current) {
      return;
    }

    messagePendingRef.current = true;
    setIsStartingMessage(true);
    setFollowError('');

    try {
      const data = await createOrGetConversationRequest(profile._id);
      const convId = data?.conversation?._id;
      if (convId) {
        navigate(`/messages?conversation=${encodeURIComponent(convId)}`);
      } else {
        setFollowError('Could not open conversation. Please try again.');
      }
    } catch (error) {
      setFollowError(extractApiError(error, 'Could not start conversation. Please try again.').message);
    } finally {
      messagePendingRef.current = false;
      setIsStartingMessage(false);
    }
  };

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <nav className={styles.topBar} aria-label="Profile navigation">
          <Link to="/" className={styles.backLink}>
            &larr; Back to Home
          </Link>
          <ThemeSelector compact />
        </nav>

        {successMessage ? (
          <div className={styles.successBanner} role="status">
            {successMessage}
          </div>
        ) : null}

        <section className={styles.card} aria-label="Profile summary">
          <div className={styles.headerRow}>
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`${profile.name}'s avatar`}
                className={styles.avatar}
                onError={() => setImageError(true)}
              />
            ) : (
              <div className={styles.avatarFallback} aria-label={`${profile.name}'s default avatar`}>
                {getInitials(profile.name)}
              </div>
            )}

            {isOwnProfile ? (
              <Link to="/profile/edit" className={styles.editButton}>
                Edit Profile
              </Link>
            ) : (
              <div className={styles.profileActions}>
                <button
                  type="button"
                  className={styles.messageButton}
                  onClick={handleStartMessage}
                  disabled={isStartingMessage}
                  aria-busy={isStartingMessage}
                >
                  {isStartingMessage ? 'Opening...' : 'Message'}
                </button>
                <button
                  type="button"
                  className={`${styles.followButton} ${isFollowing ? styles.followingButton : ''}`}
                  onClick={handleToggleFollow}
                  disabled={isFollowPending}
                  aria-busy={isFollowPending}
                  aria-pressed={isFollowing}
                >
                  {isFollowPending
                    ? isFollowing
                      ? 'Unfollowing...'
                      : 'Following...'
                    : isFollowing
                      ? 'Following'
                      : 'Follow'}
                </button>
              </div>
            )}
          </div>

          {followError ? (
            <p className={styles.followError} role="alert">
              {followError}
            </p>
          ) : null}

          <div className={styles.identity}>
            <h1 className={styles.name}>{profile.name}</h1>
            <p className={styles.username}>@{profile.username}</p>
            {profile.bio ? (
              <p className={styles.bio}>{profile.bio}</p>
            ) : isOwnProfile ? (
              <p className={styles.bioPlaceholder}>No bio yet. Add a short bio in Edit Profile.</p>
            ) : null}
            {joinedLabel ? (
              <p className={styles.joined}>
                <svg
                  className={styles.joinedIcon}
                  viewBox="0 0 24 24"
                  width="15"
                  height="15"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>
                  Joined <time dateTime={profile.createdAt}>{joinedLabel}</time>
                </span>
              </p>
            ) : null}
          </div>

          <div className={styles.statsRow} aria-label="Profile statistics">
            <button
              type="button"
              className={styles.statButton}
              onClick={() => setActiveListModal('followers')}
            >
              <strong className={styles.statValue}>{profile.followersCount ?? 0}</strong>{' '}
              Followers
            </button>
            <button
              type="button"
              className={styles.statButton}
              onClick={() => setActiveListModal('following')}
            >
              <strong className={styles.statValue}>{profile.followingCount ?? 0}</strong>{' '}
              Following
            </button>
          </div>
        </section>

        <section aria-label="User posts">
          <h2 className={styles.sectionTitle}>Posts</h2>
          <PostList
            posts={posts}
            currentUserId={currentUser?._id || ''}
            isInitialLoading={isPostsLoading}
            initialError={postsError}
            onRetryInitial={() => loadUserPosts(profile._id)}
            hasMore={hasMore}
            isLoadingMore={isLoadingMore}
            loadMoreError={loadMoreError}
            onLoadMore={handleLoadMorePosts}
            pendingLikeIds={pendingLikeIds}
            likeErrors={likeErrors}
            onToggleLike={handleToggleLike}
            commentsByPost={commentsByPost}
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
            emptyTitle="No posts yet"
            emptyMessage={
              isOwnProfile
                ? 'Share your first update from the Feed.'
                : `@${profile.username} hasn't posted yet.`
            }
          />
        </section>
      </div>

      {activeListModal ? (
        <FollowListModal
          userId={profile._id}
          profileName={profile.name}
          listType={activeListModal}
          onClose={() => setActiveListModal(null)}
        />
      ) : null}
    </main>
  );
}
