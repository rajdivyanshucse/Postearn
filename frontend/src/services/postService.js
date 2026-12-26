import api from './api.js';

export const DEFAULT_FEED_LIMIT = 10;

export const createPostRequest = async ({ content = '', image = null }) => {
  const trimmedContent = typeof content === 'string' ? content.trim() : '';

  if (image) {
    const formData = new FormData();
    if (trimmedContent.length > 0) {
      formData.append('content', trimmedContent);
    }
    formData.append('image', image);

    // Let Axios/browser set Content-Type with the multipart boundary automatically
    const response = await api.post('/posts', formData);
    return response?.data?.data || {};
  }

  // Keep Phase 8 JSON contract for text-only posts
  const response = await api.post('/posts', {
    content: trimmedContent,
  });
  return response?.data?.data || {};
};

export const getFeedPostsRequest = async ({ limit = DEFAULT_FEED_LIMIT, cursor = null } = {}) => {
  const params = { limit };
  if (cursor) {
    params.cursor = cursor;
  }

  const response = await api.get('/posts', { params });
  return response?.data?.data || { posts: [], pagination: { limit, hasMore: false, nextCursor: null } };
};

export const likePostRequest = async (postId) => {
  const response = await api.post(`/posts/${encodeURIComponent(postId)}/like`);
  return response?.data?.data || {};
};

export const unlikePostRequest = async (postId) => {
  const response = await api.delete(`/posts/${encodeURIComponent(postId)}/like`);
  return response?.data?.data || {};
};
