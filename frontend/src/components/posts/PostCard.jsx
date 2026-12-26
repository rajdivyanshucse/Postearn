import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getInitials } from '../../utils/profileValidation.js';
import styles from './PostCard.module.css';

const formatPostTime = (isoDate) => {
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
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export default function PostCard({ post }) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const author = post?.author || {};
  const authorName = author.name || 'Unknown User';
  const username = author.username || 'unknown';
  const profileUrl = author._id && author.username ? `/profile/${author.username}` : null;
  const avatarUrl = author.profileImage?.url && !avatarFailed ? author.profileImage.url : '';
  const hasContent = typeof post?.content === 'string' && post.content.trim().length > 0;
  const imageUrl = typeof post?.image?.url === 'string' ? post.image.url.trim() : '';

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
      </header>

      {hasContent ? <p className={styles.content}>{post.content}</p> : null}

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
    </article>
  );
}
