import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getInitials } from '../../utils/profileValidation.js';
import { MAX_POST_CONTENT_LENGTH } from '../../utils/postValidation.js';
import CommentsSection from './CommentsSection.jsx';
import styles from './PostCard.module.css';

const formatPostTime = (isoDate) => {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

function HeartIcon({ filled }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

function CommentIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

export default function PostCard({
  post,
  currentUserId,
  isLikePending = false,
  likeError = '',
  onToggleLike,
  commentState,
  onToggleComments,
  onRetryComments,
  onLoadMoreComments,
  onAddComment,
  onDeleteComment,
  onEditPost,
  onDeletePost,
}) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(post?.content || '');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [shareFeedback, setShareFeedback] = useState('');
  const [shareError, setShareError] = useState('');

  const menuRef = useRef(null);
  const savingEditRef = useRef(false);
  const deletingRef = useRef(false);

  const author = post?.author || {};
  const authorName = author.name || 'Unknown User';
  const username = author.username || 'unknown';
  const profileUrl = author._id && author.username ? `/profile/${author.username}` : null;
  const avatarUrl = author.profileImage?.url && !avatarFailed ? author.profileImage.url : '';
  const rawContent = typeof post?.content === 'string' ? post.content : '';
  const hasContent = rawContent.trim().length > 0;
  const imageUrl = typeof post?.image?.url === 'string' ? post.image.url.trim() : '';

  const isOwner = Boolean(
    currentUserId && author._id && String(currentUserId) === String(author._id)
  );
  const showOwnerMenu = isOwner && (typeof onEditPost === 'function' || typeof onDeletePost === 'function');

  const isLiked = Boolean(post?.isLiked);
  const likeCount = typeof post?.likeCount === 'number' ? post.likeCount : 0;
  const commentCount = typeof post?.commentCount === 'number' ? post.commentCount : 0;
  const isCommentsOpen = Boolean(commentState?.isOpen);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const trimmedDraft = editDraft.trim();
  const originalTrimmed = rawContent.trim();
  const isDraftTooLong = editDraft.length > MAX_POST_CONTENT_LENGTH;
  const isDraftEmptyInvalid = trimmedDraft.length === 0 && !imageUrl;
  const isDraftUnchanged = trimmedDraft === originalTrimmed;
  const canSaveEdit = !isSavingEdit && !isDraftTooLong && !isDraftEmptyInvalid && !isDraftUnchanged;

  const openEditor = () => {
    setMenuOpen(false);
    setConfirmingDelete(false);
    setDeleteError('');
    setEditDraft(rawContent);
    setEditError('');
    setIsEditing(true);
  };

  const cancelEditor = () => {
    if (isSavingEdit) return;
    setIsEditing(false);
    setEditDraft(rawContent);
    setEditError('');
  };

  const handleSaveEdit = async (event) => {
    event.preventDefault();
    if (!canSaveEdit || savingEditRef.current || typeof onEditPost !== 'function') {
      return;
    }

    savingEditRef.current = true;
    setIsSavingEdit(true);
    setEditError('');

    try {
      const result = await onEditPost(post._id, trimmedDraft);
      if (result?.ok) {
        setIsEditing(false);
        setEditError('');
      } else {
        setEditError(result?.error || 'Could not update post. Please try again.');
      }
    } finally {
      savingEditRef.current = false;
      setIsSavingEdit(false);
    }
  };

  const openDeleteConfirm = () => {
    setMenuOpen(false);
    setIsEditing(false);
    setEditError('');
    setDeleteError('');
    setConfirmingDelete(true);
  };

  const handleConfirmDelete = async () => {
    if (deletingRef.current || typeof onDeletePost !== 'function') {
      return;
    }

    deletingRef.current = true;
    setIsDeleting(true);
    setDeleteError('');

    try {
      const result = await onDeletePost(post._id);
      if (!result?.ok) {
        setDeleteError(result?.error || 'Could not delete post. Please try again.');
      }
    } finally {
      deletingRef.current = false;
      setIsDeleting(false);
    }
  };

  const handleShare = async () => {
    setShareFeedback('');
    setShareError('');
    const shareUrl = `${window.location.origin}/posts/${post._id}`;
    const shareData = {
      title: `${authorName} on Postearn`,
      text: hasContent ? rawContent.slice(0, 120) : 'Check out this post on Postearn',
      url: shareUrl,
    };

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share(shareData);
        setShareFeedback('Shared!');
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareUrl);
        setShareFeedback('Link copied!');
        return;
      }

      setShareError('Sharing is not supported in this browser.');
    } catch (error) {
      // User dismissed native share sheet
      if (error?.name === 'AbortError') {
        return;
      }
      setShareError('Could not copy or share link.');
    }
  };

  return (
    <article className={styles.card}>
      <header className={styles.header}>
        {profileUrl ? (
          <Link to={profileUrl} className={styles.avatarLink} aria-label={`${authorName}'s profile`}>
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`${authorName}'s avatar`}
                className={styles.avatar}
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <span className={styles.avatarFallback} aria-hidden="true">
                {getInitials(authorName)}
              </span>
            )}
          </Link>
        ) : avatarUrl ? (
          <img
            src={avatarUrl}
            alt={`${authorName}'s avatar`}
            className={styles.avatar}
            onError={() => setAvatarFailed(true)}
          />
        ) : (
          <span className={styles.avatarFallback} aria-hidden="true">
            {getInitials(authorName)}
          </span>
        )}

        <div className={styles.authorMeta}>
          <div className={styles.authorRow}>
            {profileUrl ? (
              <Link to={profileUrl} className={styles.authorName}>
                {authorName}
              </Link>
            ) : (
              <span className={styles.authorName}>{authorName}</span>
            )}
            <span className={styles.handle}>@{username}</span>
          </div>
          {post?.createdAt ? (
            <time className={styles.timestamp} dateTime={post.createdAt}>
              {formatPostTime(post.createdAt)}
            </time>
          ) : null}
        </div>

        {showOwnerMenu ? (
          <div className={styles.menuContainer} ref={menuRef}>
            <button
              type="button"
              className={styles.menuTrigger}
              aria-label="Post actions"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              &vellip;
            </button>

            {menuOpen ? (
              <div className={styles.menu} role="menu" aria-label="Post actions menu">
                {typeof onEditPost === 'function' ? (
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    onClick={openEditor}
                  >
                    Edit post
                  </button>
                ) : null}
                {typeof onDeletePost === 'function' ? (
                  <button
                    type="button"
                    role="menuitem"
                    className={`${styles.menuItem} ${styles.menuItemDanger}`}
                    onClick={openDeleteConfirm}
                  >
                    Delete post
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      {isEditing ? (
        <form className={styles.editForm} onSubmit={handleSaveEdit} noValidate>
          <label htmlFor={`edit-post-${post._id}`} className={styles.srOnly}>
            Edit post content
          </label>
          <textarea
            id={`edit-post-${post._id}`}
            className={`${styles.editTextarea} ${isDraftTooLong ? styles.editTextareaInvalid : ''}`}
            value={editDraft}
            onChange={(event) => {
              setEditDraft(event.target.value);
              if (editError) setEditError('');
            }}
            disabled={isSavingEdit}
            rows={4}
          />
          <div className={styles.editFooter}>
            <span className={`${styles.editCounter} ${isDraftTooLong ? styles.editCounterOver : ''}`}>
              {editDraft.length} / {MAX_POST_CONTENT_LENGTH}
            </span>
            <div className={styles.editActions}>
              <button
                type="button"
                className={styles.cancelButton}
                onClick={cancelEditor}
                disabled={isSavingEdit}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={styles.saveButton}
                disabled={!canSaveEdit}
                aria-busy={isSavingEdit}
              >
                {isSavingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
          {isDraftEmptyInvalid ? (
            <p className={styles.actionError} role="alert">
              A post must contain text, an image, or both.
            </p>
          ) : null}
          {editError ? (
            <p className={styles.actionError} role="alert">
              {editError}
            </p>
          ) : null}
        </form>
      ) : hasContent ? (
        <p className={styles.content}>{rawContent}</p>
      ) : null}

      {confirmingDelete ? (
        <div className={styles.deleteConfirmBox} role="region" aria-label="Confirm post deletion">
          <p className={styles.deleteConfirmText}>Delete this post permanently?</p>
          <div className={styles.deleteConfirmActions}>
            <button
              type="button"
              className={styles.cancelButton}
              onClick={() => {
                if (!isDeleting) {
                  setConfirmingDelete(false);
                  setDeleteError('');
                }
              }}
              disabled={isDeleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className={styles.confirmDeleteButton}
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              aria-busy={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </div>
          {deleteError ? (
            <p className={styles.actionError} role="alert">
              {deleteError}
            </p>
          ) : null}
        </div>
      ) : null}

      {imageUrl ? (
        <div className={styles.imageWrapper}>
          <img
            src={imageUrl}
            alt={hasContent ? `Image attached by ${authorName}` : `Post image by ${authorName}`}
            className={styles.image}
            loading="lazy"
          />
        </div>
      ) : null}

      {(typeof onToggleLike === 'function' || typeof onToggleComments === 'function' || post?._id) ? (
        <footer className={styles.actionsBar}>
          {typeof onToggleLike === 'function' ? (
            <button
              type="button"
              className={`${styles.likeButton} ${isLiked ? styles.liked : ''}`}
              onClick={() => onToggleLike(post._id)}
              disabled={isLikePending}
              aria-pressed={isLiked}
              aria-busy={isLikePending}
              aria-label={isLiked ? `Unlike post (${likeCount} likes)` : `Like post (${likeCount} likes)`}
            >
              <HeartIcon filled={isLiked} />
              <span>{likeCount}</span>
            </button>
          ) : null}

          {typeof onToggleComments === 'function' ? (
            <button
              type="button"
              className={`${styles.commentButton} ${isCommentsOpen ? styles.commentButtonActive : ''}`}
              onClick={() => onToggleComments(post._id)}
              aria-expanded={isCommentsOpen}
              aria-label={`Comments (${commentCount})`}
            >
              <CommentIcon />
              <span>{commentCount}</span>
            </button>
          ) : null}

          <button
            type="button"
            className={styles.shareButton}
            onClick={handleShare}
            aria-label="Share post"
          >
            <ShareIcon />
            <span>Share</span>
          </button>

          {shareFeedback ? (
            <span className={styles.shareFeedback} role="status">
              {shareFeedback}
            </span>
          ) : null}

          {shareError ? (
            <p className={styles.likeError} role="alert">
              {shareError}
            </p>
          ) : null}

          {likeError ? (
            <p className={styles.likeError} role="alert">
              {likeError}
            </p>
          ) : null}
        </footer>
      ) : null}

      {isCommentsOpen ? (
        <CommentsSection
          postId={post._id}
          currentUserId={currentUserId}
          commentState={commentState}
          onRetryLoad={onRetryComments}
          onLoadMore={onLoadMoreComments}
          onAddComment={onAddComment}
          onDeleteComment={onDeleteComment}
        />
      ) : null}
    </article>
  );
}
