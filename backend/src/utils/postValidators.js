import mongoose from 'mongoose';
import AppError from './appError.js';

export const MAX_POST_CONTENT_LENGTH = 1000;
export const MAX_COMMENT_LENGTH = 500;
export const DEFAULT_FEED_LIMIT = 10;
export const MAX_FEED_LIMIT = 20;
export const DEFAULT_FEED_SORT = 'newest';
export const DEFAULT_FEED_TYPE = 'all';
export const ALLOWED_FEED_SORTS = Object.freeze(['newest', 'oldest', 'popular']);
export const ALLOWED_FEED_TYPES = Object.freeze(['all', 'text', 'image']);
const ALLOWED_FEED_SORT_SET = new Set(ALLOWED_FEED_SORTS);
const ALLOWED_FEED_TYPE_SET = new Set(ALLOWED_FEED_TYPES);
export const DEFAULT_COMMENTS_LIMIT = 10;
export const MAX_COMMENTS_LIMIT = 20;
export const DEFAULT_REPLIES_LIMIT = 5;
export const MAX_REPLIES_LIMIT = 20;
export const MAX_REPLY_LENGTH = 500;
export const ALLOWED_CREATE_POST_FIELDS = Object.freeze(['content']);
const ALLOWED_FIELD_SET = new Set(ALLOWED_CREATE_POST_FIELDS);
const ALLOWED_COMMENT_FIELD_SET = new Set(['text']);
const ALLOWED_REPLY_FIELD_SET = new Set(['text']);
const MAX_CURSOR_LENGTH = 256;

export const encodeFeedCursor = (createdAt, id, { sort = DEFAULT_FEED_SORT, likeCount } = {}) => {
  const date = createdAt instanceof Date ? createdAt : new Date(createdAt);
  const payload = {
    sort,
    createdAt: date.toISOString(),
    id: String(id),
  };

  if (sort === 'popular') {
    payload.likeCount = typeof likeCount === 'number' ? likeCount : 0;
  }

  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
};

export const decodeFeedCursor = (rawCursor, expectedSort = DEFAULT_FEED_SORT) => {
  if (typeof rawCursor !== 'string' || rawCursor.trim().length === 0 || rawCursor.length > MAX_CURSOR_LENGTH) {
    throw new AppError('Invalid pagination cursor.', 400, 'INVALID_CURSOR');
  }

  let parsed;
  try {
    const decoded = Buffer.from(rawCursor, 'base64url').toString('utf8');
    parsed = JSON.parse(decoded);
  } catch {
    throw new AppError('Invalid pagination cursor.', 400, 'INVALID_CURSOR');
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.createdAt !== 'string' ||
    typeof parsed.id !== 'string' ||
    !mongoose.Types.ObjectId.isValid(parsed.id)
  ) {
    throw new AppError('Invalid pagination cursor.', 400, 'INVALID_CURSOR');
  }

  // Reject cursors generated for a different sort mode
  if (parsed.sort !== undefined && parsed.sort !== expectedSort) {
    throw new AppError('Pagination cursor does not match the selected sort order.', 400, 'INVALID_CURSOR');
  }

  const cursorDate = new Date(parsed.createdAt);
  if (Number.isNaN(cursorDate.getTime())) {
    throw new AppError('Invalid pagination cursor.', 400, 'INVALID_CURSOR');
  }

  if (expectedSort === 'popular') {
    if (
      typeof parsed.likeCount !== 'number' ||
      !Number.isInteger(parsed.likeCount) ||
      parsed.likeCount < 0
    ) {
      throw new AppError('Invalid pagination cursor for popular sort.', 400, 'INVALID_CURSOR');
    }

    return {
      sort: 'popular',
      likeCount: parsed.likeCount,
      createdAt: cursorDate,
      id: new mongoose.Types.ObjectId(parsed.id),
    };
  }

  return {
    sort: expectedSort,
    createdAt: cursorDate,
    id: new mongoose.Types.ObjectId(parsed.id),
  };
};

export const validateFeedQuery = (query = {}) => {
  let limit = DEFAULT_FEED_LIMIT;

  if (query.limit !== undefined && query.limit !== '') {
    const rawLimit = String(query.limit);
    if (!/^\d+$/.test(rawLimit)) {
      throw new AppError('Query parameter "limit" must be a positive integer.', 400, 'INVALID_LIMIT');
    }
    const parsedLimit = Number(rawLimit);
    if (!Number.isSafeInteger(parsedLimit) || parsedLimit < 1) {
      throw new AppError('Query parameter "limit" must be at least 1.', 400, 'INVALID_LIMIT');
    }
    limit = Math.min(parsedLimit, MAX_FEED_LIMIT);
  }

  let sort = DEFAULT_FEED_SORT;
  if (query.sort !== undefined && query.sort !== '') {
    const rawSort = typeof query.sort === 'string' ? query.sort.trim().toLowerCase() : '';
    if (!ALLOWED_FEED_SORT_SET.has(rawSort)) {
      throw new AppError(
        `Query parameter "sort" must be one of: ${ALLOWED_FEED_SORTS.join(', ')}.`,
        400,
        'INVALID_SORT'
      );
    }
    sort = rawSort;
  }

  let type = DEFAULT_FEED_TYPE;
  if (query.type !== undefined && query.type !== '') {
    const rawType = typeof query.type === 'string' ? query.type.trim().toLowerCase() : '';
    if (!ALLOWED_FEED_TYPE_SET.has(rawType)) {
      throw new AppError(
        `Query parameter "type" must be one of: ${ALLOWED_FEED_TYPES.join(', ')}.`,
        400,
        'INVALID_TYPE'
      );
    }
    type = rawType;
  }

  let cursor = null;
  if (query.cursor !== undefined && query.cursor !== '') {
    cursor = decodeFeedCursor(query.cursor, sort);
  }

  return { limit, sort, type, cursor };
};

export const validatePostIdParam = (rawPostId) => {
  if (typeof rawPostId !== 'string' || !mongoose.Types.ObjectId.isValid(rawPostId)) {
    throw new AppError('Invalid post ID format.', 400, 'INVALID_ID');
  }
  return new mongoose.Types.ObjectId(rawPostId);
};

export const validateCommentIdParam = (rawCommentId) => {
  if (typeof rawCommentId !== 'string' || !mongoose.Types.ObjectId.isValid(rawCommentId)) {
    throw new AppError('Invalid comment ID format.', 400, 'INVALID_ID');
  }
  return new mongoose.Types.ObjectId(rawCommentId);
};

export const validateReplyIdParam = (rawReplyId) => {
  if (typeof rawReplyId !== 'string' || !mongoose.Types.ObjectId.isValid(rawReplyId)) {
    throw new AppError('Invalid reply ID format.', 400, 'INVALID_ID');
  }
  return new mongoose.Types.ObjectId(rawReplyId);
};

export const validateCreateReplyInput = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Reply payload must be a JSON object.', 400, 'VALIDATION_ERROR');
  }

  const unsupportedKeys = Object.keys(body).filter((key) => !ALLOWED_REPLY_FIELD_SET.has(key));
  if (unsupportedKeys.length > 0) {
    throw new AppError(
      `Unsupported or protected reply field(s): ${unsupportedKeys.join(', ')}.`,
      400,
      'UNSUPPORTED_REPLY_FIELD',
      unsupportedKeys.map((field) => ({
        field,
        message: `Field "${field}" cannot be provided when creating a reply.`,
      }))
    );
  }

  if (!Object.hasOwn(body, 'text') || typeof body.text !== 'string') {
    throw new AppError('Reply text must be a non-empty string.', 400, 'VALIDATION_ERROR', [
      { field: 'text', message: 'Reply text must be a non-empty string.' },
    ]);
  }

  const text = body.text.trim();
  if (text.length === 0) {
    throw new AppError('Reply text cannot be empty.', 400, 'VALIDATION_ERROR', [
      { field: 'text', message: 'Reply text cannot be empty.' },
    ]);
  }

  if (text.length > MAX_REPLY_LENGTH) {
    throw new AppError(
      `Reply text must be at most ${MAX_REPLY_LENGTH} characters long.`,
      400,
      'VALIDATION_ERROR',
      [{ field: 'text', message: `Reply text must be at most ${MAX_REPLY_LENGTH} characters long.` }]
    );
  }

  return { text };
};

const MAX_REPLIES_PAGE = 1000;

export const validateRepliesQuery = (query = {}) => {
  let page = 1;
  if (query.page !== undefined && query.page !== '') {
    const rawPage = String(query.page);
    if (
      !/^\d+$/.test(rawPage) ||
      Number(rawPage) < 1 ||
      !Number.isSafeInteger(Number(rawPage)) ||
      Number(rawPage) > MAX_REPLIES_PAGE
    ) {
      throw new AppError(
        `Query parameter "page" must be an integer between 1 and ${MAX_REPLIES_PAGE}.`,
        400,
        'INVALID_PAGE'
      );
    }
    page = Number(rawPage);
  }

  let limit = DEFAULT_REPLIES_LIMIT;
  if (query.limit !== undefined && query.limit !== '') {
    const rawLimit = String(query.limit);
    if (!/^\d+$/.test(rawLimit) || Number(rawLimit) < 1 || !Number.isSafeInteger(Number(rawLimit))) {
      throw new AppError('Query parameter "limit" must be a positive integer.', 400, 'INVALID_LIMIT');
    }
    limit = Math.min(Number(rawLimit), MAX_REPLIES_LIMIT);
  }

  return { page, limit };
};

export const validateCreateCommentInput = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Comment payload must be a JSON object.', 400, 'VALIDATION_ERROR');
  }

  const unsupportedKeys = Object.keys(body).filter((key) => !ALLOWED_COMMENT_FIELD_SET.has(key));
  if (unsupportedKeys.length > 0) {
    throw new AppError(
      `Unsupported or protected comment field(s): ${unsupportedKeys.join(', ')}.`,
      400,
      'UNSUPPORTED_COMMENT_FIELD',
      unsupportedKeys.map((field) => ({
        field,
        message: `Field "${field}" cannot be provided when creating a comment.`,
      }))
    );
  }

  if (!Object.hasOwn(body, 'text') || typeof body.text !== 'string') {
    throw new AppError('Comment text must be a non-empty string.', 400, 'VALIDATION_ERROR', [
      { field: 'text', message: 'Comment text must be a non-empty string.' },
    ]);
  }

  const text = body.text.trim();
  if (text.length === 0) {
    throw new AppError('Comment text cannot be empty.', 400, 'VALIDATION_ERROR', [
      { field: 'text', message: 'Comment text cannot be empty.' },
    ]);
  }

  if (text.length > MAX_COMMENT_LENGTH) {
    throw new AppError(
      `Comment text must be at most ${MAX_COMMENT_LENGTH} characters long.`,
      400,
      'VALIDATION_ERROR',
      [{ field: 'text', message: `Comment text must be at most ${MAX_COMMENT_LENGTH} characters long.` }]
    );
  }

  return { text };
};

const MAX_COMMENTS_PAGE = 1000;

export const validateCommentsQuery = (query = {}) => {
  let page = 1;
  if (query.page !== undefined && query.page !== '') {
    const rawPage = String(query.page);
    if (
      !/^\d+$/.test(rawPage) ||
      Number(rawPage) < 1 ||
      !Number.isSafeInteger(Number(rawPage)) ||
      Number(rawPage) > MAX_COMMENTS_PAGE
    ) {
      throw new AppError(
        `Query parameter "page" must be an integer between 1 and ${MAX_COMMENTS_PAGE}.`,
        400,
        'INVALID_PAGE'
      );
    }
    page = Number(rawPage);
  }

  let limit = DEFAULT_COMMENTS_LIMIT;
  if (query.limit !== undefined && query.limit !== '') {
    const rawLimit = String(query.limit);
    if (!/^\d+$/.test(rawLimit) || Number(rawLimit) < 1 || !Number.isSafeInteger(Number(rawLimit))) {
      throw new AppError('Query parameter "limit" must be a positive integer.', 400, 'INVALID_LIMIT');
    }
    limit = Math.min(Number(rawLimit), MAX_COMMENTS_LIMIT);
  }

  return { page, limit };
};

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

export const validateEditPostInput = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Post update payload must be a JSON object.', 400, 'VALIDATION_ERROR');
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
        message: `Field "${field}" cannot be modified when editing a post.`,
      }))
    );
  }

  if (!Object.hasOwn(body, 'content') || typeof body.content !== 'string') {
    throw new AppError('Post content must be a string.', 400, 'VALIDATION_ERROR', [
      { field: 'content', message: 'Post content must be a string.' },
    ]);
  }

  const content = body.content.trim();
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
