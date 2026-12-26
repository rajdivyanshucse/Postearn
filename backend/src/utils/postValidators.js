import AppError from './appError.js';

export const MAX_POST_CONTENT_LENGTH = 1000;
export const ALLOWED_CREATE_POST_FIELDS = Object.freeze(['content']);
const ALLOWED_FIELD_SET = new Set(ALLOWED_CREATE_POST_FIELDS);

export const validateCreatePostInput = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Post payload must be a JSON object.', 400, 'VALIDATION_ERROR');
  }

  const keys = Object.keys(body);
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

  if (!Object.hasOwn(body, 'content') || typeof body.content !== 'string') {
    throw new AppError('Post content must be a non-empty string.', 400, 'VALIDATION_ERROR', [
      { field: 'content', message: 'Post content must be a non-empty string.' },
    ]);
  }

  const content = body.content.trim();

  if (content.length === 0) {
    throw new AppError('Post content cannot be empty.', 400, 'VALIDATION_ERROR', [
      { field: 'content', message: 'Post content cannot be empty.' },
    ]);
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

  return { content };
};
