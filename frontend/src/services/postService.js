import api from './api.js';

export const DEFAULT_FEED_LIMIT = 10;
export const DEFAULT_FEED_SORT = 'newest';
export const DEFAULT_FEED_TYPE = 'all';
export const DEFAULT_COMMENTS_LIMIT = 10;
export const DEFAULT_REPLIES_LIMIT = 5;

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

export const getFeedPostsRequest = async ({
  limit = DEFAULT_FEED_LIMIT,
  cursor = null,
  sort = DEFAULT_FEED_SORT,
  type = DEFAULT_FEED_TYPE,
} = {}) => {
  const params = { limit, sort, type };
  if (cursor) {
    params.cursor = cursor;
  }

  const response = await api.get('/posts', { params });
  return (
    response?.data?.data || {
      posts: [],
      pagination: { limit, hasMore: false, nextCursor: null },
      filters: { sort, type },
    }
  );
};

export const likePostRequest = async (postId) => {
  const response = await api.post(`/posts/${encodeURIComponent(postId)}/like`);
  return response?.data?.data || {};
};

export const unlikePostRequest = async (postId) => {
  const response = await api.delete(`/posts/${encodeURIComponent(postId)}/like`);
  return response?.data?.data || {};
};

export const getCommentsRequest = async (postId, { page = 1, limit = DEFAULT_COMMENTS_LIMIT } = {}) => {
  const response = await api.get(`/posts/${encodeURIComponent(postId)}/comments`, {
    params: { page, limit },
  });
  return response?.data?.data || { comments: [], pagination: { page, limit, hasMore: false } };
};

export const addCommentRequest = async (postId, { text }) => {
  const response = await api.post(`/posts/${encodeURIComponent(postId)}/comments`, {
    text: text.trim(),
  });
  return response?.data?.data || {};
};

export const deleteCommentRequest = async (postId, commentId) => {
  const response = await api.delete(
    `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`
  );
  return response?.data?.data || {};
};

export const getCommentRepliesRequest = async (
  postId,
  commentId,
  { page = 1, limit = DEFAULT_REPLIES_LIMIT } = {}
) => {
  const response = await api.get(
    `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies`,
    { params: { page, limit } }
  );
  return (
    response?.data?.data || {
      replies: [],
      replyCount: 0,
      pagination: { page, limit, hasMore: false },
    }
  );
};

export const addCommentReplyRequest = async (postId, commentId, { text }) => {
  const response = await api.post(
    `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies`,
    { text: text.trim() }
  );
  return response?.data?.data || {};
};

export const deleteCommentReplyRequest = async (postId, commentId, replyId) => {
  const response = await api.delete(
    `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}`
  );
  return response?.data?.data || {};
};

export const getPostByIdRequest = async (postId) => {
  const response = await api.get(`/posts/${encodeURIComponent(postId)}`);
  return response?.data?.data || {};
};

export const editPostRequest = async (postId, { content }) => {
  const response = await api.patch(`/posts/${encodeURIComponent(postId)}`, {
    content: typeof content === 'string' ? content.trim() : '',
  });
  return response?.data?.data || {};
};

export const deletePostRequest = async (postId) => {
  const response = await api.delete(`/posts/${encodeURIComponent(postId)}`);
  return response?.data?.data || {};
};

export const getUserPostsRequest = async (userId, { limit = DEFAULT_FEED_LIMIT, cursor = null } = {}) => {
  const params = { limit };
  if (cursor) {
    params.cursor = cursor;
  }
  const response = await api.get(`/users/${encodeURIComponent(userId)}/posts`, { params });
  return response?.data?.data || { posts: [], pagination: { limit, hasMore: false, nextCursor: null } };
};
