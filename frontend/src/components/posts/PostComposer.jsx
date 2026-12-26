import { useEffect, useRef, useState } from 'react';
import { createPostRequest } from '../../services/postService.js';
import { extractApiError } from '../../services/api.js';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_POST_CONTENT_LENGTH,
  validateImageFile,
  validatePostContent,
} from '../../utils/postValidation.js';
import styles from './PostComposer.module.css';

export default function PostComposer({ onPostCreated }) {
  const [content, setContent] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const fileInputRef = useRef(null);
  const previewUrlRef = useRef('');

  const revokePreview = (url) => {
    if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  };

  useEffect(() => {
    previewUrlRef.current = previewUrl;
  }, [previewUrl]);

  // Always revoke any active object URL on unmount to prevent memory leaks
  useEffect(() => () => revokePreview(previewUrlRef.current), []);

  const clearImageSelection = () => {
    revokePreview(previewUrlRef.current);
    previewUrlRef.current = '';
    setPreviewUrl('');
    setSelectedImage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const trimmedLength = content.trim().length;
  const rawLength = content.length;
  const hasImage = Boolean(selectedImage);
  const isEmpty = trimmedLength === 0 && !hasImage;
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

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const imageError = validateImageFile(file);
    if (imageError) {
      setError(imageError);
      setSuccessMessage('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    // Revoke previous preview before replacing it
    revokePreview(previewUrlRef.current);
    const nextUrl =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : '';

    previewUrlRef.current = nextUrl;
    setSelectedImage(file);
    setPreviewUrl(nextUrl);
    setError('');
    setSuccessMessage('');
  };

  const handleRemoveImage = () => {
    clearImageSelection();
    if (error) {
      setError('');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const contentError = validatePostContent(content, { hasImage });
    if (contentError) {
      setError(contentError);
      setSuccessMessage('');
      return;
    }

    const imageError = validateImageFile(selectedImage);
    if (imageError) {
      setError(imageError);
      setSuccessMessage('');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setError('');
    setSuccessMessage('');

    try {
      const data = await createPostRequest({
        content,
        image: selectedImage,
      });
      const createdPost = data.post;

      if (!createdPost) {
        setError('Post could not be confirmed. Please try again.');
        return;
      }

      setContent('');
      clearImageSelection();
      setSuccessMessage('Post published successfully.');
      if (typeof onPostCreated === 'function') {
        onPostCreated(createdPost);
      }
    } catch (err) {
      // Preserve both text and selected image on failure; never show false success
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

      {selectedImage && previewUrl ? (
        <div className={styles.previewWrapper}>
          <img
            src={previewUrl}
            alt="Selected post preview"
            className={styles.previewImage}
          />
          <button
            type="button"
            className={styles.removeImageButton}
            onClick={handleRemoveImage}
            disabled={isSubmitting}
            aria-label="Remove selected image"
          >
            Remove
          </button>
          <p className={styles.previewMeta}>{selectedImage.name}</p>
        </div>
      ) : null}

      <input
        ref={fileInputRef}
        id="post-composer-image"
        type="file"
        accept={ALLOWED_IMAGE_MIME_TYPES.join(',')}
        onChange={handleFileChange}
        disabled={isSubmitting}
        className={styles.hiddenFileInput}
        aria-label="Upload post image"
      />

      <div className={styles.footer}>
        <div className={styles.leftControls}>
          <button
            type="button"
            className={styles.photoButton}
            onClick={() => fileInputRef.current?.click()}
            disabled={isSubmitting}
          >
            {selectedImage ? 'Change Photo' : 'Add Photo'}
          </button>
          <p id="post-composer-counter" className={counterClass} aria-live="polite">
            {rawLength} / {MAX_POST_CONTENT_LENGTH}
          </p>
        </div>

        <button
          type="submit"
          className={styles.submitButton}
          disabled={isDisabled}
          aria-busy={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <span className={styles.spinner} aria-hidden="true" />
              {selectedImage ? 'Uploading...' : 'Posting...'}
            </>
          ) : (
            'Post'
          )}
        </button>
      </div>

      <p className={styles.hint}>Optional image: JPEG, PNG, or WebP up to 5 MB.</p>
    </form>
  );
}
