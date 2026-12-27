import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getInitials } from '../../utils/profileValidation.js';
import { extractApiError } from '../../services/api.js';
import {
  addCommentReplyRequest,
  DEFAULT_REPLIES_LIMIT,
  deleteCommentReplyRequest,
  getCommentRepliesRequest,
} from '../../services/postService.js';
import styles from './CommentsSection.module.css';

export const MAX_COMMENT_LENGTH = 500;
export const MAX_REPLY_LENGTH = 500;

const formatCommentTime = (isoDate) => {
  if (!isoDate) {
    return '';
  }
  const date = new Date(isoDate);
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

function CommentAvatar({ url, name, small = false }) {
  const [failed, setFailed] = useState(false);

  if (url && !failed) {
    return (
      <img
        src={url}
        alt={`${name}'s avatar`}
        className={small ? styles.replyAvatar : styles.avatar}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span
      className={small ? styles.replyAvatarFallback : styles.avatarFallback}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}

const createEmptyReplyState = () => ({
  isOpen: false,
  hasLoaded: false,
  items: [],
  page: 1,
  hasMore: false,
  isLoading: false,
  error: '',
  isLoadingMore: false,
  loadMoreError: '',
});

export default function CommentsSection({
  postId,
  currentUserId,
  commentState,
  onRetryLoad,
  onLoadMore,
  onAddComment,
  onDeleteComment,
}) {
  const [draftText, setDraftText] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingIds, setDeletingIds] = useState(() => new Set());
  const [deleteErrors, setDeleteErrors] = useState({});

  // Local one-level reply state scoped per parent comment
  const [repliesByComment, setRepliesByComment] = useState({});
  const [replyCounts, setReplyCounts] = useState({});
  const [activeReplyCommentId, setActiveReplyCommentId] = useState(null);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [replyErrors, setReplyErrors] = useState({});
  const [submittingReplyIds, setSubmittingReplyIds] = useState(() => new Set());
  const [confirmDeleteReply, setConfirmDeleteReply] = useState(null);
  const [deletingReplyIds, setDeletingReplyIds] = useState(() => new Set());
  const [deleteReplyErrors, setDeleteReplyErrors] = useState({});

  const submittingRef = useRef(false);
  const submittingReplyRef = useRef(new Set());
  const fetchingReplyRef = useRef(new Set());
  const replyRequestSeqRef = useRef({});
  const repliesStateRef = useRef(repliesByComment);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    repliesStateRef.current = repliesByComment;
  }, [repliesByComment]);

  const items = commentState?.items || [];
  const isLoading = Boolean(commentState?.isLoading);
  const loadError = commentState?.error || '';
  const hasMore = Boolean(commentState?.hasMore);
  const isLoadingMore = Boolean(commentState?.isLoadingMore);
  const loadMoreError = commentState?.loadMoreError || '';

  const getReplyCountForComment = (comment) => {
    if (Object.hasOwn(replyCounts, comment._id)) {
      return replyCounts[comment._id];
    }
    return typeof comment.replyCount === 'number' ? comment.replyCount : 0;
  };

  const rawLength = draftText.length;
  const trimmedLength = draftText.trim().length;
  const isTooLong = rawLength > MAX_COMMENT_LENGTH;
  const isSubmitDisabled = isSubmitting || trimmedLength === 0 || isTooLong;

  const counterClass = isTooLong
    ? `${styles.counter} ${styles.counterError}`
    : rawLength >= MAX_COMMENT_LENGTH * 0.9
      ? `${styles.counter} ${styles.counterWarn}`
      : styles.counter;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const trimmed = draftText.trim();
    if (trimmed.length === 0) {
      setSubmitError('Comment text cannot be empty.');
      return;
    }
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      setSubmitError(`Comment text must be at most ${MAX_COMMENT_LENGTH} characters long.`);
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError('');

    const result = await onAddComment(postId, trimmed);
    submittingRef.current = false;
    setIsSubmitting(false);

    if (result?.ok) {
      setDraftText('');
    } else {
      // Preserve draft text on failure
      setSubmitError(result?.error || 'Could not add comment. Please try again.');
    }
  };

  const handleConfirmDelete = async (commentId) => {
    if (deletingIds.has(commentId)) {
      return;
    }

    setDeletingIds((prev) => new Set(prev).add(commentId));
    setDeleteErrors((prev) => {
      if (!prev[commentId]) return prev;
      const next = { ...prev };
      delete next[commentId];
      return next;
    });

    const result = await onDeleteComment(postId, commentId);

    setDeletingIds((prev) => {
      const next = new Set(prev);
      next.delete(commentId);
      return next;
    });

    if (result?.ok) {
      setConfirmDeleteId(null);
      if (activeReplyCommentId === commentId) {
        setActiveReplyCommentId(null);
      }
      setRepliesByComment((prev) => {
        if (!prev[commentId]) return prev;
        const next = { ...prev };
        delete next[commentId];
        return next;
      });
    } else {
      setDeleteErrors((prev) => ({
        ...prev,
        [commentId]: result?.error || 'Could not delete comment. Please try again.',
      }));
    }
  };

  const fetchRepliesPage = async (commentId, targetPage = 1) => {
    if (fetchingReplyRef.current.has(commentId)) {
      return;
    }

    const isFirstPage = targetPage === 1;
    const seq = (replyRequestSeqRef.current[commentId] || 0) + 1;
    replyRequestSeqRef.current[commentId] = seq;
    fetchingReplyRef.current.add(commentId);

    setRepliesByComment((prev) => {
      const existing = prev[commentId] || createEmptyReplyState();
      return {
        ...prev,
        [commentId]: {
          ...existing,
          isOpen: true,
          isLoading: isFirstPage,
          error: isFirstPage ? '' : existing.error,
          isLoadingMore: !isFirstPage,
          loadMoreError: '',
        },
      };
    });

    try {
      const data = await getCommentRepliesRequest(postId, commentId, {
        page: targetPage,
        limit: DEFAULT_REPLIES_LIMIT,
      });

      if (!isMountedRef.current || replyRequestSeqRef.current[commentId] !== seq) {
        return;
      }

      const fetched = Array.isArray(data?.replies) ? data.replies : [];
      if (typeof data?.replyCount === 'number') {
        setReplyCounts((prev) => ({ ...prev, [commentId]: data.replyCount }));
      }

      setRepliesByComment((prev) => {
        const existing = prev[commentId] || createEmptyReplyState();
        return {
          ...prev,
          [commentId]: {
            ...existing,
            isOpen: true,
            hasLoaded: true,
            items: isFirstPage
              ? mergeUniqueById([], fetched)
              : mergeUniqueById(existing.items, fetched),
            page: targetPage,
            hasMore: Boolean(data?.pagination?.hasMore),
            isLoading: false,
            error: '',
            isLoadingMore: false,
            loadMoreError: '',
          },
        };
      });
    } catch (error) {
      if (!isMountedRef.current || replyRequestSeqRef.current[commentId] !== seq) {
        return;
      }
      const message = extractApiError(error, 'Could not load replies. Please try again.').message;
      setRepliesByComment((prev) => {
        const existing = prev[commentId] || createEmptyReplyState();
        return {
          ...prev,
          [commentId]: {
            ...existing,
            isLoading: false,
            error: isFirstPage ? message : existing.error,
            isLoadingMore: false,
            loadMoreError: !isFirstPage ? message : '',
          },
        };
      });
    } finally {
      fetchingReplyRef.current.delete(commentId);
    }
  };

  const handleToggleReplies = (commentId) => {
    const existing = repliesStateRef.current[commentId];
    if (existing?.isOpen) {
      setRepliesByComment((prev) => ({
        ...prev,
        [commentId]: { ...prev[commentId], isOpen: false },
      }));
      return;
    }

    if (existing?.hasLoaded) {
      setRepliesByComment((prev) => ({
        ...prev,
        [commentId]: { ...prev[commentId], isOpen: true },
      }));
      return;
    }

    fetchRepliesPage(commentId, 1);
  };

  const handleOpenReplyForm = (commentId) => {
    setActiveReplyCommentId((prev) => (prev === commentId ? null : commentId));
    setReplyErrors((prev) => {
      if (!prev[commentId]) return prev;
      const next = { ...prev };
      delete next[commentId];
      return next;
    });
  };

  const handleSubmitReply = async (event, comment) => {
    event.preventDefault();
    const commentId = comment._id;
    if (submittingReplyRef.current.has(commentId)) {
      return;
    }

    const rawDraft = replyDrafts[commentId] || '';
    const trimmed = rawDraft.trim();
    if (trimmed.length === 0) {
      setReplyErrors((prev) => ({ ...prev, [commentId]: 'Reply text cannot be empty.' }));
      return;
    }
    if (trimmed.length > MAX_REPLY_LENGTH) {
      setReplyErrors((prev) => ({
        ...prev,
        [commentId]: `Reply text must be at most ${MAX_REPLY_LENGTH} characters long.`,
      }));
      return;
    }

    submittingReplyRef.current.add(commentId);
    setSubmittingReplyIds((prev) => new Set(prev).add(commentId));
    setReplyErrors((prev) => {
      if (!prev[commentId]) return prev;
      const next = { ...prev };
      delete next[commentId];
      return next;
    });

    try {
      const data = await addCommentReplyRequest(postId, commentId, { text: trimmed });
      if (!isMountedRef.current) {
        return;
      }

      if (!data?.reply?._id) {
        setReplyErrors((prev) => ({
          ...prev,
          [commentId]: 'Reply could not be confirmed. Please try again.',
        }));
        return;
      }

      const nextCount =
        typeof data.replyCount === 'number'
          ? data.replyCount
          : getReplyCountForComment(comment) + 1;

      setReplyCounts((prev) => ({ ...prev, [commentId]: nextCount }));
      setRepliesByComment((prev) => {
        const existing = prev[commentId] || createEmptyReplyState();
        const merged = mergeUniqueById(existing.items, [data.reply]);
        return {
          ...prev,
          [commentId]: {
            ...existing,
            isOpen: true,
            hasLoaded: existing.hasLoaded || nextCount <= merged.length,
            items: merged,
            hasMore: existing.hasLoaded ? existing.hasMore : nextCount > merged.length,
            error: '',
          },
        };
      });
      setReplyDrafts((prev) => ({ ...prev, [commentId]: '' }));
      setActiveReplyCommentId(null);
    } catch (error) {
      if (!isMountedRef.current) {
        return;
      }
      // Preserve draft text on failure
      const message = extractApiError(error, 'Could not post reply. Please try again.').message;
      setReplyErrors((prev) => ({ ...prev, [commentId]: message }));
    } finally {
      submittingReplyRef.current.delete(commentId);
      if (isMountedRef.current) {
        setSubmittingReplyIds((prev) => {
          const next = new Set(prev);
          next.delete(commentId);
          return next;
        });
      }
    }
  };

  const handleConfirmDeleteReply = async (comment, replyId) => {
    const commentId = comment._id;
    if (deletingReplyIds.has(replyId)) {
      return;
    }

    setDeletingReplyIds((prev) => new Set(prev).add(replyId));
    setDeleteReplyErrors((prev) => {
      if (!prev[replyId]) return prev;
      const next = { ...prev };
      delete next[replyId];
      return next;
    });

    try {
      const data = await deleteCommentReplyRequest(postId, commentId, replyId);
      if (!isMountedRef.current) {
        return;
      }

      const nextCount =
        typeof data.replyCount === 'number'
          ? data.replyCount
          : Math.max(0, getReplyCountForComment(comment) - 1);

      setReplyCounts((prev) => ({ ...prev, [commentId]: nextCount }));
      setRepliesByComment((prev) => {
        const existing = prev[commentId];
        if (!existing) return prev;
        return {
          ...prev,
          [commentId]: {
            ...existing,
            items: existing.items.filter((item) => item._id !== replyId),
          },
        };
      });
      setConfirmDeleteReply(null);
    } catch (error) {
      if (!isMountedRef.current) {
        return;
      }
      const message = extractApiError(error, 'Could not delete reply. Please try again.').message;
      setDeleteReplyErrors((prev) => ({ ...prev, [replyId]: message }));
    } finally {
      if (isMountedRef.current) {
        setDeletingReplyIds((prev) => {
          const next = new Set(prev);
          next.delete(replyId);
          return next;
        });
      }
    }
  };

  const inputId = `comment-input-${postId}`;

  return (
    <section className={styles.section} aria-label="Comments">
      <form className={styles.composer} onSubmit={handleSubmit} noValidate>
        <label className={styles.label} htmlFor={inputId}>
          Add a comment
        </label>

        {submitError ? (
          <p className={styles.alertError} role="alert">
            {submitError}
          </p>
        ) : null}

        <textarea
          id={inputId}
          value={draftText}
          onChange={(e) => {
            setDraftText(e.target.value);
            if (submitError) setSubmitError('');
          }}
          disabled={isSubmitting}
          placeholder="Write a comment..."
          aria-invalid={isTooLong || Boolean(submitError)}
          className={`${styles.textarea} ${isTooLong ? styles.textareaError : ''}`}
        />

        <div className={styles.composerFooter}>
          <p className={counterClass} aria-live="polite">
            {rawLength} / {MAX_COMMENT_LENGTH}
          </p>
          <button
            type="submit"
            className={styles.submitButton}
            disabled={isSubmitDisabled}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? 'Posting...' : 'Comment'}
          </button>
        </div>
      </form>

      {isLoading ? (
        <p className={styles.statusText} role="status">
          Loading comments...
        </p>
      ) : loadError ? (
        <div className={styles.alertError} role="alert">
          <span>{loadError}</span>
          <button type="button" className={styles.inlineButton} onClick={() => onRetryLoad(postId)}>
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className={styles.statusText}>No comments yet. Be the first to comment.</p>
      ) : (
        <div className={styles.list}>
          {items.map((comment) => {
            const author = comment.author || {};
            const authorName = author.name || 'Deleted User';
            const username = author.username || 'deleted';
            const isOwner = Boolean(currentUserId && author._id && currentUserId === author._id);
            const isDeleting = deletingIds.has(comment._id);
            const isConfirming = confirmDeleteId === comment._id;
            const profileUrl = author._id && author.username ? `/profile/${author.username}` : null;

            const replyCount = getReplyCountForComment(comment);
            const replyState = repliesByComment[comment._id] || createEmptyReplyState();
            const isReplyFormOpen = activeReplyCommentId === comment._id;
            const replyDraft = replyDrafts[comment._id] || '';
            const replyRawLength = replyDraft.length;
            const replyTooLong = replyRawLength > MAX_REPLY_LENGTH;
            const isReplySubmitting = submittingReplyIds.has(comment._id);
            const isReplySubmitDisabled =
              isReplySubmitting || replyDraft.trim().length === 0 || replyTooLong;
            const replyError = replyErrors[comment._id] || '';
            const replyInputId = `reply-input-${comment._id}`;
            const replyCounterClass = replyTooLong
              ? `${styles.counter} ${styles.counterError}`
              : replyRawLength >= MAX_REPLY_LENGTH * 0.9
                ? `${styles.counter} ${styles.counterWarn}`
                : styles.counter;

            return (
              <div key={comment._id} className={styles.commentThread}>
                <div className={styles.commentItem}>
                  <CommentAvatar
                    key={author.profileImage?.url || 'default'}
                    url={author.profileImage?.url}
                    name={authorName}
                  />

                  <div className={styles.bubble}>
                    <div className={styles.commentHeader}>
                      <div className={styles.authorRow}>
                        {profileUrl ? (
                          <Link to={profileUrl} className={styles.authorName}>
                            {authorName}
                          </Link>
                        ) : (
                          <span className={styles.authorName}>{authorName}</span>
                        )}
                        <span className={styles.meta}>@{username}</span>
                        {comment.createdAt ? (
                          <time className={styles.meta} dateTime={comment.createdAt}>
                            {formatCommentTime(comment.createdAt)}
                          </time>
                        ) : null}
                      </div>

                      {isOwner ? (
                        <div className={styles.deleteControls}>
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                className={styles.confirmDeleteButton}
                                onClick={() => handleConfirmDelete(comment._id)}
                                disabled={isDeleting}
                              >
                                {isDeleting ? 'Deleting...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                className={styles.cancelDeleteButton}
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={isDeleting}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className={styles.deleteButton}
                              onClick={() => setConfirmDeleteId(comment._id)}
                              aria-label="Delete comment"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>

                    <p className={styles.commentText}>{comment.text}</p>

                    <div className={styles.commentActions}>
                      <button
                        type="button"
                        className={styles.replyActionButton}
                        onClick={() => handleOpenReplyForm(comment._id)}
                        aria-expanded={isReplyFormOpen}
                      >
                        Reply
                      </button>

                      {replyCount > 0 || replyState.isOpen ? (
                        <button
                          type="button"
                          className={styles.toggleRepliesButton}
                          onClick={() => handleToggleReplies(comment._id)}
                          aria-expanded={replyState.isOpen}
                        >
                          {replyState.isOpen
                            ? 'Hide replies'
                            : `View ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}`}
                        </button>
                      ) : null}
                    </div>

                    {deleteErrors[comment._id] ? (
                      <p className={styles.alertError} role="alert">
                        {deleteErrors[comment._id]}
                      </p>
                    ) : null}
                  </div>
                </div>

                {isReplyFormOpen ? (
                  <form
                    className={styles.replyComposer}
                    onSubmit={(event) => handleSubmitReply(event, comment)}
                    noValidate
                  >
                    <label className={styles.replyLabel} htmlFor={replyInputId}>
                      Replying to @{username}
                    </label>

                    {replyError ? (
                      <p className={styles.alertError} role="alert">
                        {replyError}
                      </p>
                    ) : null}

                    <textarea
                      id={replyInputId}
                      value={replyDraft}
                      onChange={(e) => {
                        const value = e.target.value;
                        setReplyDrafts((prev) => ({ ...prev, [comment._id]: value }));
                        if (replyErrors[comment._id]) {
                          setReplyErrors((prev) => {
                            const next = { ...prev };
                            delete next[comment._id];
                            return next;
                          });
                        }
                      }}
                      disabled={isReplySubmitting}
                      placeholder={`Write a reply to @${username}...`}
                      aria-invalid={replyTooLong || Boolean(replyError)}
                      className={`${styles.replyTextarea} ${replyTooLong ? styles.textareaError : ''}`}
                    />

                    <div className={styles.composerFooter}>
                      <p className={replyCounterClass} aria-live="polite">
                        {replyRawLength} / {MAX_REPLY_LENGTH}
                      </p>
                      <div className={styles.replyFormActions}>
                        <button
                          type="button"
                          className={styles.cancelDeleteButton}
                          onClick={() => {
                            setActiveReplyCommentId(null);
                            setReplyErrors((prev) => {
                              const next = { ...prev };
                              delete next[comment._id];
                              return next;
                            });
                          }}
                          disabled={isReplySubmitting}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className={styles.submitButton}
                          disabled={isReplySubmitDisabled}
                          aria-busy={isReplySubmitting}
                        >
                          {isReplySubmitting ? 'Replying...' : 'Reply'}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : null}

                {replyState.isOpen ? (
                  <div className={styles.repliesBranch} aria-label={`Replies to ${authorName}`}>
                    {replyState.isLoading ? (
                      <p className={styles.statusText} role="status">
                        Loading replies...
                      </p>
                    ) : replyState.error ? (
                      <div className={styles.alertError} role="alert">
                        <span>{replyState.error}</span>
                        <button
                          type="button"
                          className={styles.inlineButton}
                          onClick={() => fetchRepliesPage(comment._id, 1)}
                        >
                          Retry
                        </button>
                      </div>
                    ) : replyState.items.length === 0 ? (
                      <p className={styles.statusText}>No replies yet.</p>
                    ) : (
                      <div className={styles.repliesList}>
                        {replyState.items.map((reply) => {
                          const rAuthor = reply.author || {};
                          const rName = rAuthor.name || 'Deleted User';
                          const rUsername = rAuthor.username || 'deleted';
                          const isReplyOwner = Boolean(
                            currentUserId && rAuthor._id && currentUserId === rAuthor._id
                          );
                          const isDeletingReply = deletingReplyIds.has(reply._id);
                          const isConfirmingReply = confirmDeleteReply === reply._id;
                          const rProfileUrl =
                            rAuthor._id && rAuthor.username ? `/profile/${rAuthor.username}` : null;

                          return (
                            <div key={reply._id} className={styles.replyItem}>
                              <CommentAvatar
                                key={rAuthor.profileImage?.url || 'default'}
                                url={rAuthor.profileImage?.url}
                                name={rName}
                                small
                              />
                              <div className={styles.replyBubble}>
                                <div className={styles.commentHeader}>
                                  <div className={styles.authorRow}>
                                    {rProfileUrl ? (
                                      <Link to={rProfileUrl} className={styles.authorName}>
                                        {rName}
                                      </Link>
                                    ) : (
                                      <span className={styles.authorName}>{rName}</span>
                                    )}
                                    <span className={styles.meta}>@{rUsername}</span>
                                    {reply.createdAt ? (
                                      <time className={styles.meta} dateTime={reply.createdAt}>
                                        {formatCommentTime(reply.createdAt)}
                                      </time>
                                    ) : null}
                                  </div>

                                  {isReplyOwner ? (
                                    <div className={styles.deleteControls}>
                                      {isConfirmingReply ? (
                                        <>
                                          <button
                                            type="button"
                                            className={styles.confirmDeleteButton}
                                            onClick={() =>
                                              handleConfirmDeleteReply(comment, reply._id)
                                            }
                                            disabled={isDeletingReply}
                                          >
                                            {isDeletingReply ? 'Deleting...' : 'Confirm'}
                                          </button>
                                          <button
                                            type="button"
                                            className={styles.cancelDeleteButton}
                                            onClick={() => setConfirmDeleteReply(null)}
                                            disabled={isDeletingReply}
                                          >
                                            Cancel
                                          </button>
                                        </>
                                      ) : (
                                        <button
                                          type="button"
                                          className={styles.deleteButton}
                                          onClick={() => setConfirmDeleteReply(reply._id)}
                                          aria-label="Delete reply"
                                        >
                                          Delete
                                        </button>
                                      )}
                                    </div>
                                  ) : null}
                                </div>

                                <p className={styles.commentText}>{reply.text}</p>

                                {deleteReplyErrors[reply._id] ? (
                                  <p className={styles.alertError} role="alert">
                                    {deleteReplyErrors[reply._id]}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {replyState.loadMoreError ? (
                      <div className={styles.alertError} role="alert">
                        <span>{replyState.loadMoreError}</span>
                        <button
                          type="button"
                          className={styles.inlineButton}
                          onClick={() => fetchRepliesPage(comment._id, (replyState.page || 1) + 1)}
                        >
                          Retry
                        </button>
                      </div>
                    ) : null}

                    {replyState.hasMore ? (
                      <button
                        type="button"
                        className={styles.loadMoreReplies}
                        onClick={() =>
                          fetchRepliesPage(
                            comment._id,
                            replyState.hasLoaded ? (replyState.page || 1) + 1 : 1
                          )
                        }
                        disabled={replyState.isLoadingMore || replyState.isLoading}
                      >
                        {replyState.isLoadingMore ? 'Loading replies...' : 'Load more replies'}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {loadMoreError ? (
        <div className={styles.alertError} role="alert">
          <span>{loadMoreError}</span>
          <button type="button" className={styles.inlineButton} onClick={() => onLoadMore(postId)}>
            Retry
          </button>
        </div>
      ) : null}

      {hasMore ? (
        <button
          type="button"
          className={styles.loadMoreComments}
          onClick={() => onLoadMore(postId)}
          disabled={isLoadingMore}
        >
          {isLoadingMore ? 'Loading more...' : 'Load more comments'}
        </button>
      ) : null}
    </section>
  );
}
