import api from './api.js';

export const createPostRequest = async ({ content }) => {
  const response = await api.post('/posts', {
    content: content.trim(),
  });
  return response?.data?.data || {};
};
