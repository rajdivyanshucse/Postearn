import styles from './MessageBubble.module.css';

const formatMessageTime = (isoDate) => {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export default function MessageBubble({ message }) {
  const isOwn = Boolean(message.isOwn);

  return (
    <div className={`${styles.row} ${isOwn ? styles.rowOwn : styles.rowOther}`}>
      <div className={`${styles.bubble} ${isOwn ? styles.bubbleOwn : styles.bubbleOther}`}>
        <p className={styles.text}>{message.text}</p>
        <div className={styles.meta}>
          {message.createdAt ? (
            <time className={styles.time} dateTime={message.createdAt}>
              {formatMessageTime(message.createdAt)}
            </time>
          ) : null}
          {isOwn ? (
            <span className={styles.readStatus}>{message.isRead ? 'Read' : 'Sent'}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
