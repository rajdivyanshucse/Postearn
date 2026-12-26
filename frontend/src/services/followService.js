import api from './api.js';

export const DEFAULT_FOLLOW_LIST_LIMIT = 10;

export const followUserRequest = async (userId) => {
  const response = await api.post(`/users/${encodeURIComponent(userId)}/follow`);
  return response?.data?.data || {};
};

export const unfollowUserRequest = async (userId) => {
  const response = await api.delete(`/users/${encodeURIComponent(userId)}/follow`);
  return response?.data?.data || {};
};

export const getFollowersRequest = async (userId, { page = 1, limit = DEFAULT_FOLLOW_LIST_LIMIT } = {}) => {
  const response = await api.get(`/users/${encodeURIComponent(userId)}/followers`, {
    params: { page, limit },
  });
  return response?.data?.data || { users: [], pagination: { page, limit, hasMore: false } };
};

export const getFollowingRequest = async (userId, { page = 1, limit = DEFAULT_FOLLOW_LIST_LIMIT } = {}) => {
  const response = await api.get(`/users/${encodeURIComponent(userId)}/following`, {
    params: { page, limit },
  });
  return response?.data?.data || { users: [], pagination: { page, limit, hasMore: false } };
};
