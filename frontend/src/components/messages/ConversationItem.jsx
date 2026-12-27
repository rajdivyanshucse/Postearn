import { useState } from 'react';
import { getInitials } from '../../utils/profileValidation.js';
import styles from './ConversationItem.module.css';

const formatShortTime = (isoDate) => {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

function Avatar({ url, name }) {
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

export default function ConversationItem({ conversation, isActive, onSelect }) {
  const other = conversation.otherUser || {};
  const name = other.name || 'Deleted User';
  const username = other.username || 'deleted';
  const previewText = conversation.lastMessage?.text || 'Start a conversation';
  const timeLabel = formatShortTime(
    conversation.lastMessage?.createdAt || conversation.lastMessageAt
  );
  const unread = conversation.unreadCount || 0;

  return (
    <button
      type="button"
      className={`${styles.item} ${isActive ? styles.itemActive : ''}`}
      onClick={() => onSelect(conversation._id)}
      aria-current={isActive ? 'true' : undefined}
    >
      <Avatar key={other.profileImage?.url || 'default'} url={other.profileImage?.url} name={name} />

      <span className={styles.content}>
        <span className={styles.topRow}>
          <span className={styles.name}>{name}</span>
          {timeLabel ? <span className={styles.time}>{timeLabel}</span> : null}
        </span>
        <span className={styles.username}>@{username}</span>
        <span className={styles.bottomRow}>
          <span className={`${styles.preview} ${unread > 0 ? styles.previewUnread : ''}`}>
            {previewText}
          </span>
          {unread > 0 ? (
            <span className={styles.unreadBadge} aria-label={`${unread} unread messages`}>
              {unread > 99 ? '99+' : unread}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}
