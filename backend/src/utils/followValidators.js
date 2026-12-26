import mongoose from 'mongoose';
import AppError from './appError.js';

export const DEFAULT_FOLLOW_LIST_LIMIT = 10;
export const MAX_FOLLOW_LIST_LIMIT = 20;
export const MAX_FOLLOW_LIST_PAGE = 1000;

export const validateUserIdParam = (rawUserId) => {
  if (typeof rawUserId !== 'string' || !mongoose.Types.ObjectId.isValid(rawUserId)) {
    throw new AppError('Invalid user ID format.', 400, 'INVALID_ID');
  }
  return new mongoose.Types.ObjectId(rawUserId);
};

export const rejectFollowRequestBody = (body) => {
  if (body === undefined || body === null) {
    return;
  }

  if (typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Follow requests must not include a request body.', 400, 'UNSUPPORTED_FOLLOW_FIELD');
  }

  const keys = Object.keys(body);
  if (keys.length > 0) {
    throw new AppError(
      `Unsupported or protected follow field(s): ${keys.join(', ')}.`,
      400,
      'UNSUPPORTED_FOLLOW_FIELD',
      keys.map((field) => ({
        field,
        message: `Field "${field}" cannot be supplied on follow/unfollow requests.`,
      }))
    );
  }
};

export const validateFollowListQuery = (query = {}) => {
  let page = 1;
  if (query.page !== undefined && query.page !== '') {
    const rawPage = String(query.page);
    if (
      !/^\d+$/.test(rawPage) ||
      Number(rawPage) < 1 ||
      !Number.isSafeInteger(Number(rawPage)) ||
      Number(rawPage) > MAX_FOLLOW_LIST_PAGE
    ) {
      throw new AppError(
        `Query parameter "page" must be an integer between 1 and ${MAX_FOLLOW_LIST_PAGE}.`,
        400,
        'INVALID_PAGE'
      );
    }
    page = Number(rawPage);
  }

  let limit = DEFAULT_FOLLOW_LIST_LIMIT;
  if (query.limit !== undefined && query.limit !== '') {
    const rawLimit = String(query.limit);
    if (!/^\d+$/.test(rawLimit) || Number(rawLimit) < 1 || !Number.isSafeInteger(Number(rawLimit))) {
      throw new AppError('Query parameter "limit" must be a positive integer.', 400, 'INVALID_LIMIT');
    }
    limit = Math.min(Number(rawLimit), MAX_FOLLOW_LIST_LIMIT);
  }

  return { page, limit };
};
