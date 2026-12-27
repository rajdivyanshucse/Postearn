import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getInitials } from '../../utils/profileValidation.js';
import MessageBubble from './MessageBubble.jsx';
import MessageComposer from './MessageComposer.jsx';
import styles from './ChatWindow.module.css';

function HeaderAvatar({ url, name }) {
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

export default function ChatWindow({
  conversation,
  messages,
  isLoading,
  error,
  onRetry,
  hasMore,
  isLoadingMore,
  loadMoreError,
  onLoadMore,
  draft,
  onDraftChange,
  onSend,
  isSending,
  sendError,
  onBack,
  scrollTriggerKey,
}) {
  const scrollRef = useRef(null);
  const wasNearBottomRef = useRef(true);
  const prevConversationIdRef = useRef(null);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    wasNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !conversation) return;
    const isNewConv = prevConversationIdRef.current !== conversation._id;
    prevConversationIdRef.current = conversation._id;

    if (isNewConv || wasNearBottomRef.current || scrollTriggerKey > 0) {
      el.scrollTop = el.scrollHeight;
    }
  }, [conversation, messages.length, scrollTriggerKey]);

  if (!conversation) {
    return (
      <section className={styles.emptyPanel} aria-label="Chat window">
        <h2 className={styles.emptyTitle}>Select a conversation</h2>
        <p className={styles.emptyText}>
          Choose a conversation from the list, or visit a user&apos;s profile to send a message.
        </p>
      </section>
    );
  }

  const other = conversation.otherUser || {};
  const name = other.name || 'Deleted User';
  const username = other.username || 'deleted';
  const profileUrl = other._id && other.username ? `/profile/${other.username}` : null;

  return (
    <section className={styles.window} aria-label={`Chat with ${name}`}>
      <header className={styles.header}>
        <button
          type="button"
          className={styles.backButton}
          onClick={onBack}
          aria-label="Back to conversations"
        >
          &larr; Back
        </button>

        <HeaderAvatar
          key={other.profileImage?.url || 'default'}
          url={other.profileImage?.url}
          name={name}
        />

        <div className={styles.headerMeta}>
          {profileUrl ? (
            <Link to={profileUrl} className={styles.name}>
              {name}
            </Link>
          ) : (
            <span className={styles.name}>{name}</span>
          )}
          <span className={styles.username}>@{username}</span>
        </div>
      </header>

      <div className={styles.messagesArea} ref={scrollRef} onScroll={handleScroll}>
        {isLoading ? (
          <p className={styles.stateText} role="status">
            Loading messages...
          </p>
        ) : error ? (
          <div className={styles.errorBox} role="alert">
            <p className={styles.errorText}>{error}</p>
            <button type="button" className={styles.retryButton} onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : (
          <>
            {hasMore ? (
              <div className={styles.loadOlderRow}>
                {loadMoreError ? (
                  <p className={styles.inlineError} role="alert">
                    {loadMoreError}
                  </p>
                ) : null}
                <button
                  type="button"
                  className={styles.loadOlderButton}
                  onClick={onLoadMore}
                  disabled={isLoadingMore}
                >
                  {isLoadingMore ? 'Loading...' : 'Load older messages'}
                </button>
              </div>
            ) : null}

            {messages.length === 0 ? (
              <p className={styles.stateText}>
                No messages yet. Say hello to @{username}!
              </p>
            ) : (
              <div className={styles.messagesList}>
                {messages.map((msg) => (
                  <MessageBubble key={msg._id} message={msg} />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <MessageComposer
        draft={draft}
        onDraftChange={onDraftChange}
        onSend={onSend}
        isSending={isSending}
        error={sendError}
      />
    </section>
  );
}
