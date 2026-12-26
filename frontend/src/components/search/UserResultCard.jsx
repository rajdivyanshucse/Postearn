import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getInitials } from '../../utils/profileValidation.js';
import styles from './UserResultCard.module.css';

export default function UserResultCard({
  user,
  isFollowPending = false,
  followError = '',
  onToggleFollow,
}) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const avatarUrl = user?.profileImage?.url && !avatarFailed ? user.profileImage.url : '';
  const isFollowing = Boolean(user?.isFollowing);
  const followersCount = typeof user?.followersCount === 'number' ? user.followersCount : 0;

  return (
    <article className={styles.card}>
      <div className={styles.row}>
        <Link to={`/profile/${user.username}`} className={styles.userLink}>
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
          <div className={styles.meta}>
            <span className={styles.name}>{user.name}</span>
            <span className={styles.handle}>@{user.username}</span>
            <span className={styles.count}>
              {followersCount} {followersCount === 1 ? 'follower' : 'followers'}
            </span>
          </div>
        </Link>

        {typeof onToggleFollow === 'function' ? (
          <button
            type="button"
            className={`${styles.followButton} ${isFollowing ? styles.followingButton : ''}`}
            onClick={() => onToggleFollow(user._id)}
            disabled={isFollowPending}
            aria-busy={isFollowPending}
            aria-pressed={isFollowing}
            aria-label={isFollowing ? `Unfollow ${user.name}` : `Follow ${user.name}`}
          >
            {isFollowPending
              ? isFollowing
                ? 'Unfollowing...'
                : 'Following...'
              : isFollowing
                ? 'Following'
                : 'Follow'}
          </button>
        ) : null}
      </div>

      {followError ? (
        <p className={styles.followError} role="alert">
          {followError}
        </p>
      ) : null}
    </article>
  );
}
