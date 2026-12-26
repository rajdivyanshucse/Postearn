import { useRef, useState } from 'react';
import { createPostRequest } from '../../services/postService.js';
import { extractApiError } from '../../services/api.js';
import { MAX_POST_CONTENT_LENGTH, validatePostContent } from '../../utils/postValidation.js';
import styles from './PostComposer.module.css';

export default function PostComposer({ onPostCreated }) {
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);

  const trimmedLength = content.trim().length;
  const rawLength = content.length;
  const isEmpty = trimmedLength === 0;
  const isTooLong = rawLength > MAX_POST_CONTENT_LENGTH;
  const isDisabled = isSubmitting || isEmpty || isTooLong;

  const counterClass = isTooLong
    ? `${styles.counter} ${styles.counterError}`
    : rawLength >= MAX_POST_CONTENT_LENGTH * 0.9
      ? `${styles.counter} ${styles.counterWarn}`
      : styles.counter;

  const handleChange = (event) => {
    setContent(event.target.value);
    if (error) {
      setError('');
    }
    if (successMessage) {
      setSuccessMessage('');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const validationError = validatePostContent(content);
    if (validationError) {
      setError(validationError);
      setSuccessMessage('');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setError('');
    setSuccessMessage('');

    try {
      const data = await createPostRequest({ content });
      const createdPost = data.post;

      if (!createdPost) {
        setError('Post could not be confirmed. Please try again.');
        return;
      }

      setContent('');
      setSuccessMessage('Post published successfully.');
      if (typeof onPostCreated === 'function') {
        onPostCreated(createdPost);
      }
    } catch (err) {
      // Preserve user's text on failure; never show false success
      const parsed = extractApiError(err, 'Unable to publish post. Please try again.');
      setError(parsed.message);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <form className={styles.composer} onSubmit={handleSubmit} noValidate>
      <label className={styles.label} htmlFor="post-composer-content">
        Create a post
      </label>

      {error ? (
        <p className={styles.alertError} role="alert">
          {error}
        </p>
      ) : null}

      {successMessage ? (
        <p className={styles.alertSuccess} role="status">
          {successMessage}
        </p>
      ) : null}

      <textarea
        id="post-composer-content"
        name="content"
        value={content}
        onChange={handleChange}
        disabled={isSubmitting}
        placeholder="What's on your mind?"
        aria-invalid={isTooLong || Boolean(error)}
        aria-describedby="post-composer-counter"
        className={`${styles.textarea} ${isTooLong ? styles.textareaError : ''}`}
      />

      <div className={styles.footer}>
        <p id="post-composer-counter" className={counterClass} aria-live="polite">
          {rawLength} / {MAX_POST_CONTENT_LENGTH}
        </p>

        <button
          type="submit"
          className={styles.submitButton}
          disabled={isDisabled}
          aria-busy={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <span className={styles.spinner} aria-hidden="true" />
              Posting...
            </>
          ) : (
            'Post'
          )}
        </button>
      </div>
    </form>
  );
}
