import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  addCommentRequest,
  DEFAULT_COMMENTS_LIMIT,
  deleteCommentRequest,
  deletePostRequest,
  editPostRequest,
  getCommentsRequest,
  getPostByIdRequest,
  likePostRequest,
  unlikePostRequest,
} from '../services/postService.js';
import { extractApiError } from '../services/api.js';
import LoadingScreen from '../components/common/LoadingScreen.jsx';
import ThemeSelector from '../components/common/ThemeSelector.jsx';
import PostCard from '../components/posts/PostCard.jsx';
import styles from './PostDetailPage.module.css';

const mergeUnique = (existing, incoming) => {
  const seen = new Set(existing.map((c) => c._id));
  const merged = [...existing];
  for (const item of incoming) {
    if (item?._id && !seen.has(item._id)) {
      seen.add(item._id);
      merged.push(item);
    }
  }
  return merged;
};

export default function PostDetailPage() {
  const { postId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [post, setPost] = useState(null);
  const [status, setStatus] = useState('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [isLikePending, setIsLikePending] = useState(false);
  const [likeError, setLikeError] = useState('');
  const [commentState, setCommentState] = useState(undefined);

  const likePendingRef = useRef(false);
  const fetchingCommentsRef = useRef(false);

  const loadPost = useCallback(async () => {
    if (!postId) {
      setStatus('not_found');
      return;
    }
    setStatus('loading');
    setErrorMessage('');
    try {
      const data = await getPostByIdRequest(postId);
      if (!data?.post) {
        setStatus('not_found');
        return;
      }
      setPost(data.post);
      setStatus('ready');
    } catch (error) {
      const parsed = extractApiError(error, 'Could not load post.');
      if (parsed.status === 404 || parsed.status === 400) {
        setStatus('not_found');
      } else {
        setErrorMessage(parsed.message);
        setStatus('error');
      }
    }
  }, [postId]);

  useEffect(() => {
    loadPost();
  }, [loadPost]);

  const handleToggleLike = async () => {
    if (!post || likePendingRef.current) return;
    const prevLike = { isLiked: Boolean(post.isLiked), likeCount: post.likeCount ?? 0 };
    const nextIsLiked = !prevLike.isLiked;
    const nextCount = Math.max(0, prevLike.likeCount + (nextIsLiked ? 1 : -1));

    likePendingRef.current = true;
    setIsLikePending(true);
    setLikeError('');
    setPost((p) => (p ? { ...p, isLiked: nextIsLiked, likeCount: nextCount } : p));

    try {
      const data = nextIsLiked ? await likePostRequest(post._id) : await unlikePostRequest(post._id);
      setPost((p) =>
        p
          ? {
              ...p,
              isLiked: typeof data.isLiked === 'boolean' ? data.isLiked : nextIsLiked,
              likeCount: typeof data.likeCount === 'number' ? data.likeCount : nextCount,
            }
          : p
      );
    } catch (error) {
      setPost((p) => (p ? { ...p, ...prevLike } : p));
      setLikeError(extractApiError(error, 'Could not update like.').message);
    } finally {
      likePendingRef.current = false;
      setIsLikePending(false);
    }
  };

  const fetchCommentsPage = async (targetPage = 1) => {
    if (!post || fetchingCommentsRef.current) return;
    fetchingCommentsRef.current = true;
    const isFirst = targetPage === 1;

    setCommentState((prev) => ({
      items: prev?.items || [],
      hasLoaded: prev?.hasLoaded || false,
      page: prev?.page || 1,
      hasMore: prev?.hasMore || false,
      isOpen: true,
      isLoading: isFirst,
      error: isFirst ? '' : prev?.error || '',
      isLoadingMore: !isFirst,
      loadMoreError: '',
    }));

    try {
      const data = await getCommentsRequest(post._id, { page: targetPage, limit: DEFAULT_COMMENTS_LIMIT });
      const fetched = Array.isArray(data?.comments) ? data.comments : [];
      setCommentState((prev) => ({
        ...prev,
        items: isFirst ? fetched : mergeUnique(prev?.items || [], fetched),
        hasLoaded: true,
        page: targetPage,
        hasMore: Boolean(data?.pagination?.hasMore),
        isLoading: false,
        error: '',
        isLoadingMore: false,
        loadMoreError: '',
      }));
    } catch (error) {
      const msg = extractApiError(error, 'Could not load comments.').message;
      setCommentState((prev) => ({
        ...prev,
        isLoading: false,
        error: isFirst ? msg : prev?.error || '',
        isLoadingMore: false,
        loadMoreError: !isFirst ? msg : '',
      }));
    } finally {
      fetchingCommentsRef.current = false;
    }
  };

  const handleToggleComments = () => {
    if (commentState?.isOpen) {
      setCommentState((prev) => ({ ...prev, isOpen: false }));
      return;
    }
    if (commentState?.hasLoaded) {
      setCommentState((prev) => ({ ...prev, isOpen: true }));
      return;
    }
    fetchCommentsPage(1);
  };

  const handleAddComment = async (id, text) => {
    try {
      const data = await addCommentRequest(id, { text });
      if (!data?.comment?._id) return { ok: false, error: 'Comment could not be confirmed.' };
      setCommentState((prev) => ({
        ...(prev || { isOpen: true, hasLoaded: true, page: 1, hasMore: false, isLoading: false, error: '', isLoadingMore: false, loadMoreError: '', items: [] }),
        items: mergeUnique(prev?.items || [], [data.comment]),
        hasLoaded: true,
      }));
      setPost((p) => (p ? { ...p, commentCount: typeof data.commentCount === 'number' ? data.commentCount : (p.commentCount || 0) + 1 } : p));
      return { ok: true, comment: data.comment };
    } catch (error) {
      return { ok: false, error: extractApiError(error, 'Could not add comment.').message };
    }
  };

  const handleDeleteComment = async (id, commentId) => {
    try {
      const data = await deleteCommentRequest(id, commentId);
      setCommentState((prev) => (prev ? { ...prev, items: prev.items.filter((c) => c._id !== commentId) } : prev));
      setPost((p) => (p ? { ...p, commentCount: typeof data.commentCount === 'number' ? data.commentCount : Math.max(0, (p.commentCount || 1) - 1) } : p));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: extractApiError(error, 'Could not delete comment.').message };
    }
  };

  const handleEditPost = async (id, content) => {
    try {
      const data = await editPostRequest(id, { content });
      if (!data?.post?._id) return { ok: false, error: 'Post update could not be confirmed.' };
      setPost((prev) => (prev ? { ...prev, ...data.post } : prev));
      return { ok: true, post: data.post };
    } catch (error) {
      return { ok: false, error: extractApiError(error, 'Could not update post.').message };
    }
  };

  const handleDeletePost = async (id) => {
    try {
      await deletePostRequest(id);
      navigate('/', { replace: true });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: extractApiError(error, 'Could not delete post.').message };
    }
  };

  if (status === 'loading') return <LoadingScreen message="Loading post..." />;

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <nav className={styles.topBar} aria-label="Post navigation">
          <Link to="/" className={styles.backLink}>
            &larr; Back to Feed
          </Link>
          <ThemeSelector compact />
        </nav>

        {status === 'not_found' ? (
          <section className={styles.stateCard}>
            <h1 className={styles.title}>Post not found</h1>
            <p className={styles.text}>This post may have been deleted or the link is invalid.</p>
            <Link to="/" className={styles.primaryLink}>
              Return to Feed
            </Link>
          </section>
        ) : status === 'error' ? (
          <section className={styles.stateCard} role="alert">
            <h1 className={styles.title}>Unable to load post</h1>
            <p className={styles.text}>{errorMessage}</p>
            <button type="button" className={styles.retryButton} onClick={loadPost}>
              Try Again
            </button>
          </section>
        ) : (
          <PostCard
            post={post}
            currentUserId={user?._id || ''}
            isLikePending={isLikePending}
            likeError={likeError}
            onToggleLike={handleToggleLike}
            commentState={commentState}
            onToggleComments={handleToggleComments}
            onRetryComments={() => fetchCommentsPage(1)}
            onLoadMoreComments={() => commentState?.hasMore && fetchCommentsPage((commentState.page || 1) + 1)}
            onAddComment={handleAddComment}
            onDeleteComment={handleDeleteComment}
            onEditPost={handleEditPost}
            onDeletePost={handleDeletePost}
          />
        )}
      </div>
    </main>
  );
}
