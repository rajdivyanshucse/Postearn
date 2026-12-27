import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getInitials } from '../../utils/profileValidation.js';
import styles from './CommentsSection.module.css';

export const MAX_COMMENT_LENGTH = 500;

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

function CommentAvatar({ url, name }) {
  const [failed, setFailed] = useState(false);

  if (url && !failed) {
    return (
      <img
        src={url}
        alt={`${name}'s avatar`}
        className={styles.avatar}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span className={styles.avatarFallback} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}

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

  const submittingRef = useRef(false);

  const items = commentState?.items || [];
  const isLoading = Boolean(commentState?.isLoading);
  const loadError = commentState?.error || '';
  const hasMore = Boolean(commentState?.hasMore);
  const isLoadingMore = Boolean(commentState?.isLoadingMore);
  const loadMoreError = commentState?.loadMoreError || '';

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
    } else {
      setDeleteErrors((prev) => ({
        ...prev,
        [commentId]: result?.error || 'Could not delete comment. Please try again.',
      }));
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

            return (
              <div key={comment._id} className={styles.commentItem}>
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

                  {deleteErrors[comment._id] ? (
                    <p className={styles.alertError} role="alert">
                      {deleteErrors[comment._id]}
                    </p>
                  ) : null}
                </div>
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
