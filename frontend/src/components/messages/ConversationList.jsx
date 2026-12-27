import { Link } from 'react-router-dom';
import ConversationItem from './ConversationItem.jsx';
import styles from './ConversationList.module.css';

export default function ConversationList({
  conversations,
  activeConversationId,
  isLoading,
  error,
  onRetry,
  onSelectConversation,
}) {
  return (
    <aside className={styles.sidebar} aria-label="Conversations">
      <div className={styles.header}>
        <h2 className={styles.title}>Conversations</h2>
      </div>

      <div className={styles.body}>
        {isLoading ? (
          <p className={styles.stateText} role="status">
            Loading conversations...
          </p>
        ) : error ? (
          <div className={styles.errorBox} role="alert">
            <p className={styles.errorText}>{error}</p>
            <button type="button" className={styles.retryButton} onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : conversations.length === 0 ? (
          <div className={styles.emptyBox}>
            <p className={styles.emptyTitle}>No conversations yet</p>
            <p className={styles.emptyText}>
              Visit someone&apos;s profile and click <strong>Message</strong> to start chatting.
            </p>
            <Link to="/search" className={styles.searchLink}>
              Find people
            </Link>
          </div>
        ) : (
          <ul className={styles.list}>
            {conversations.map((conversation) => (
              <li key={conversation._id} className={styles.listItem}>
                <ConversationItem
                  conversation={conversation}
                  isActive={conversation._id === activeConversationId}
                  onSelect={onSelectConversation}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
