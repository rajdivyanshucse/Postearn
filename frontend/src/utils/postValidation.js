export const MAX_POST_CONTENT_LENGTH = 1000;

export const validatePostContent = (rawContent) => {
  if (typeof rawContent !== 'string') {
    return 'Post content must be text.';
  }

  const trimmed = rawContent.trim();
  if (trimmed.length === 0) {
    return 'Write something before posting.';
  }

  if (trimmed.length > MAX_POST_CONTENT_LENGTH) {
    return `Post content must be at most ${MAX_POST_CONTENT_LENGTH} characters long.`;
  }

  return '';
};
