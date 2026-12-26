import api from './api.js';

export const DEFAULT_SEARCH_LIMIT = 10;
export const MAX_SEARCH_QUERY_LENGTH = 100;

export const searchUsersRequest = async ({ q, page = 1, limit = DEFAULT_SEARCH_LIMIT }) => {
  const response = await api.get('/search/users', {
    params: { q: q.trim(), page, limit },
  });
  return response?.data?.data || { query: q.trim(), users: [], pagination: { page, limit, hasMore: false } };
};

export const searchPostsRequest = async ({ q, page = 1, limit = DEFAULT_SEARCH_LIMIT }) => {
  const response = await api.get('/search/posts', {
    params: { q: q.trim(), page, limit },
  });
  return response?.data?.data || { query: q.trim(), posts: [], pagination: { page, limit, hasMore: false } };
};
