import { useRef } from 'react';
import { MAX_MESSAGE_LENGTH } from '../../services/messageService.js';
import styles from './MessageComposer.module.css';

export default function MessageComposer({
  draft,
  onDraftChange,
  onSend,
  isSending,
  error,
}) {
  const submittingRef = useRef(false);
  const rawLength = draft.length;
  const trimmedLength = draft.trim().length;
  const isTooLong = rawLength > MAX_MESSAGE_LENGTH;
  const isDisabled = isSending || trimmedLength === 0 || isTooLong;

  const counterClass = isTooLong
    ? `${styles.counter} ${styles.counterError}`
    : rawLength >= MAX_MESSAGE_LENGTH * 0.9
      ? `${styles.counter} ${styles.counterWarn}`
      : styles.counter;

  const triggerSend = async () => {
    if (isDisabled || submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    try {
      await onSend();
    } finally {
      submittingRef.current = false;
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    triggerSend();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      triggerSend();
    }
  };

  return (
    <form className={styles.composer} onSubmit={handleSubmit} noValidate>
      {error ? (
        <p className={styles.errorText} role="alert">
          {error}
        </p>
      ) : null}

      <div className={styles.inputRow}>
        <label htmlFor="message-composer-input" className={styles.srOnly}>
          Message
        </label>
        <textarea
          id="message-composer-input"
          className={`${styles.textarea} ${isTooLong ? styles.textareaError : ''}`}
          placeholder="Write a message... (Enter to send, Shift+Enter for new line)"
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isSending}
          rows={2}
          aria-invalid={isTooLong || Boolean(error)}
        />
        <button
          type="submit"
          className={styles.sendButton}
          disabled={isDisabled}
          aria-busy={isSending}
        >
          {isSending ? 'Sending...' : 'Send'}
        </button>
      </div>

      <p className={counterClass} aria-live="polite">
        {rawLength} / {MAX_MESSAGE_LENGTH}
      </p>
    </form>
  );
}
