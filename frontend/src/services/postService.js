import api from './api.js';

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
