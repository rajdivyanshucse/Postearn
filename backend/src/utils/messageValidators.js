import mongoose from 'mongoose';
import AppError from './appError.js';
import { MAX_CLIENT_MESSAGE_ID_LENGTH, MAX_MESSAGE_LENGTH } from '../models/Message.js';

export const DEFAULT_MESSAGES_LIMIT = 20;
export const MAX_MESSAGES_LIMIT = 50;
export const DEFAULT_CONVERSATIONS_LIMIT = 30;
export const MAX_CONVERSATIONS_LIMIT = 50;

const ALLOWED_CREATE_CONVERSATION_KEYS = new Set(['recipientId']);
const ALLOWED_SEND_MESSAGE_KEYS = new Set(['text', 'clientMessageId']);
const CLIENT_MESSAGE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const MAX_CURSOR_LENGTH = 256;

export const validateConversationIdParam = (rawId) => {
  if (typeof rawId !== 'string' || !mongoose.Types.ObjectId.isValid(rawId)) {
    throw new AppError('Invalid conversation ID format.', 400, 'INVALID_ID');
  }
  return new mongoose.Types.ObjectId(rawId);
};

export const validateCreateConversationInput = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Conversation payload must be a JSON object.', 400, 'VALIDATION_ERROR');
  }

  const unsupportedKeys = Object.keys(body).filter((k) => !ALLOWED_CREATE_CONVERSATION_KEYS.has(k));
  if (unsupportedKeys.length > 0) {
    throw new AppError(
      `Unsupported field(s): ${unsupportedKeys.join(', ')}.`,
      400,
      'UNSUPPORTED_FIELD'
    );
  }

  if (typeof body.recipientId !== 'string' || !mongoose.Types.ObjectId.isValid(body.recipientId)) {
    throw new AppError('A valid recipientId is required.', 400, 'INVALID_RECIPIENT_ID');
  }

  return { recipientId: new mongoose.Types.ObjectId(body.recipientId) };
};

export const validateSendMessageInput = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Message payload must be a JSON object.', 400, 'VALIDATION_ERROR');
  }

  const unsupportedKeys = Object.keys(body).filter((k) => !ALLOWED_SEND_MESSAGE_KEYS.has(k));
  if (unsupportedKeys.length > 0) {
    throw new AppError(
      `Unsupported or protected message field(s): ${unsupportedKeys.join(', ')}.`,
      400,
      'UNSUPPORTED_MESSAGE_FIELD'
    );
  }

  if (!Object.hasOwn(body, 'text') || typeof body.text !== 'string') {
    throw new AppError('Message text must be a non-empty string.', 400, 'VALIDATION_ERROR');
  }

  const text = body.text.trim();
  if (text.length === 0) {
    throw new AppError('Message text cannot be empty.', 400, 'VALIDATION_ERROR');
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    throw new AppError(
      `Message text must be at most ${MAX_MESSAGE_LENGTH} characters long.`,
      400,
      'VALIDATION_ERROR'
    );
  }

  let clientMessageId;
  if (body.clientMessageId !== undefined && body.clientMessageId !== null && body.clientMessageId !== '') {
    if (
      typeof body.clientMessageId !== 'string' ||
      body.clientMessageId.length > MAX_CLIENT_MESSAGE_ID_LENGTH ||
      !CLIENT_MESSAGE_ID_REGEX.test(body.clientMessageId)
    ) {
      throw new AppError('Invalid clientMessageId format.', 400, 'VALIDATION_ERROR');
    }
    clientMessageId = body.clientMessageId;
  }

  return { text, clientMessageId };
};

export const encodeMessageCursor = (createdAt, id) => {
  const date = createdAt instanceof Date ? createdAt : new Date(createdAt);
  return Buffer.from(
    JSON.stringify({ createdAt: date.toISOString(), id: String(id) }),
    'utf8'
  ).toString('base64url');
};

export const decodeMessageCursor = (rawCursor) => {
  if (typeof rawCursor !== 'string' || rawCursor.trim().length === 0 || rawCursor.length > MAX_CURSOR_LENGTH) {
    throw new AppError('Invalid pagination cursor.', 400, 'INVALID_CURSOR');
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(rawCursor, 'base64url').toString('utf8'));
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

  const date = new Date(parsed.createdAt);
  if (Number.isNaN(date.getTime())) {
    throw new AppError('Invalid pagination cursor.', 400, 'INVALID_CURSOR');
  }

  return {
    createdAt: date,
    id: new mongoose.Types.ObjectId(parsed.id),
  };
};

export const validateMessagesQuery = (query = {}) => {
  let limit = DEFAULT_MESSAGES_LIMIT;
  if (query.limit !== undefined && query.limit !== '') {
    const raw = String(query.limit);
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || !Number.isSafeInteger(Number(raw))) {
      throw new AppError('Query parameter "limit" must be a positive integer.', 400, 'INVALID_LIMIT');
    }
    limit = Math.min(Number(raw), MAX_MESSAGES_LIMIT);
  }

  let cursor = null;
  if (query.cursor !== undefined && query.cursor !== '') {
    cursor = decodeMessageCursor(query.cursor);
  }

  return { limit, cursor };
};

export const validateConversationsQuery = (query = {}) => {
  let limit = DEFAULT_CONVERSATIONS_LIMIT;
  if (query.limit !== undefined && query.limit !== '') {
    const raw = String(query.limit);
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || !Number.isSafeInteger(Number(raw))) {
      throw new AppError('Query parameter "limit" must be a positive integer.', 400, 'INVALID_LIMIT');
    }
    limit = Math.min(Number(raw), MAX_CONVERSATIONS_LIMIT);
  }

  return { limit };
};
