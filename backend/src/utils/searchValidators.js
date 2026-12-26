import AppError from './appError.js';

export const MAX_SEARCH_QUERY_LENGTH = 100;
export const DEFAULT_SEARCH_LIMIT = 10;
export const MAX_SEARCH_LIMIT = 20;
export const MAX_SEARCH_PAGE = 1000;

// Escapes all RegExp metacharacters so user input is always matched literally
export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const validateSearchQuery = (query = {}) => {
  if (!Object.hasOwn(query, 'q') || typeof query.q !== 'string') {
    throw new AppError('Query parameter "q" is required.', 400, 'VALIDATION_ERROR', [
      { field: 'q', message: 'Search query is required.' },
    ]);
  }

  const q = query.q.trim();
  if (q.length === 0) {
    throw new AppError('Search query cannot be empty.', 400, 'VALIDATION_ERROR', [
      { field: 'q', message: 'Search query cannot be empty.' },
    ]);
  }

  if (q.length > MAX_SEARCH_QUERY_LENGTH) {
    throw new AppError(
      `Search query must be at most ${MAX_SEARCH_QUERY_LENGTH} characters long.`,
      400,
      'VALIDATION_ERROR',
      [{ field: 'q', message: `Search query must be at most ${MAX_SEARCH_QUERY_LENGTH} characters long.` }]
    );
  }

  let page = 1;
  if (query.page !== undefined && query.page !== '') {
    const rawPage = String(query.page);
    if (
      !/^\d+$/.test(rawPage) ||
      Number(rawPage) < 1 ||
      !Number.isSafeInteger(Number(rawPage)) ||
      Number(rawPage) > MAX_SEARCH_PAGE
    ) {
      throw new AppError(
        `Query parameter "page" must be an integer between 1 and ${MAX_SEARCH_PAGE}.`,
        400,
        'INVALID_PAGE'
      );
    }
    page = Number(rawPage);
  }

  let limit = DEFAULT_SEARCH_LIMIT;
  if (query.limit !== undefined && query.limit !== '') {
    const rawLimit = String(query.limit);
    if (!/^\d+$/.test(rawLimit) || Number(rawLimit) < 1 || !Number.isSafeInteger(Number(rawLimit))) {
      throw new AppError('Query parameter "limit" must be a positive integer.', 400, 'INVALID_LIMIT');
    }
    limit = Math.min(Number(rawLimit), MAX_SEARCH_LIMIT);
  }

  return {
    q,
    escapedQ: escapeRegex(q),
    page,
    limit,
  };
};
