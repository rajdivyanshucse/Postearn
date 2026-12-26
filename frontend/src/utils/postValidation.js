export const MAX_POST_CONTENT_LENGTH = 1000;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const validateImageFile = (file) => {
  if (!file) {
    return '';
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type)) {
    return 'Only JPEG, PNG, and WebP images are allowed.';
  }

  if (file.size === 0) {
    return 'Selected image file is empty.';
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'Image must be 5 MB or smaller.';
  }

  return '';
};

export const validatePostContent = (rawContent, { hasImage = false } = {}) => {
  if (typeof rawContent !== 'string') {
    return 'Post content must be text.';
  }

  const trimmed = rawContent.trim();
  if (trimmed.length > MAX_POST_CONTENT_LENGTH) {
    return `Post content must be at most ${MAX_POST_CONTENT_LENGTH} characters long.`;
  }

  if (trimmed.length === 0 && !hasImage) {
    return 'Write something or attach an image before posting.';
  }

  return '';
};
