import AppError from './appError.js';

export const MAX_POST_CONTENT_LENGTH = 1000;
export const ALLOWED_CREATE_POST_FIELDS = Object.freeze(['content']);
const ALLOWED_FIELD_SET = new Set(ALLOWED_CREATE_POST_FIELDS);

export const validateCreatePostInput = (body, { hasImage = false } = {}) => {
  const safeBody = body === undefined && hasImage ? {} : body;

  if (!safeBody || typeof safeBody !== 'object' || Array.isArray(safeBody)) {
    throw new AppError('Post payload must be a JSON object or multipart form.', 400, 'VALIDATION_ERROR');
  }

  const keys = Object.keys(safeBody);
  const unsupportedKeys = keys.filter((key) => !ALLOWED_FIELD_SET.has(key));
  if (unsupportedKeys.length > 0) {
    throw new AppError(
      `Unsupported or protected post field(s): ${unsupportedKeys.join(', ')}.`,
      400,
      'UNSUPPORTED_POST_FIELD',
      unsupportedKeys.map((field) => ({
        field,
        message: `Field "${field}" cannot be provided when creating a post.`,
      }))
    );
  }

  let content = '';
  if (Object.hasOwn(safeBody, 'content')) {
    if (typeof safeBody.content !== 'string') {
      throw new AppError('Post content must be a string.', 400, 'VALIDATION_ERROR', [
        { field: 'content', message: 'Post content must be a string.' },
      ]);
    }
    content = safeBody.content.trim();
  }

  if (content.length > MAX_POST_CONTENT_LENGTH) {
    throw new AppError(
      `Post content must be at most ${MAX_POST_CONTENT_LENGTH} characters long.`,
      400,
      'VALIDATION_ERROR',
      [
        {
          field: 'content',
          message: `Post content must be at most ${MAX_POST_CONTENT_LENGTH} characters long.`,
        },
      ]
    );
  }

  if (content.length === 0 && !hasImage) {
    throw new AppError('A post must contain text, an image, or both.', 400, 'VALIDATION_ERROR', [
      { field: 'content', message: 'A post must contain text, an image, or both.' },
    ]);
  }

  return { content };
};
