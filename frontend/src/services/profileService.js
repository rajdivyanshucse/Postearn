import api from './api.js';

export const getProfileByUsername = async (username) => {
  const normalized = encodeURIComponent(username.trim().toLowerCase());
  const response = await api.get(`/profiles/${normalized}`);
  return response?.data?.data || {};
};

export const getMyProfile = async () => {
  const response = await api.get('/profiles/me');
  return response?.data?.data || {};
};

export const updateMyProfile = async ({ name, username, bio }) => {
  const response = await api.patch('/profiles/me', {
    name: name.trim(),
    username: username.trim().toLowerCase(),
    bio: bio.trim(),
  });
  return response?.data?.data || {};
};

export const uploadMyAvatar = async (file) => {
  const formData = new FormData();
  formData.append('avatar', file);
  // Let Axios/browser set multipart Content-Type with boundary automatically
  const response = await api.post('/profiles/me/avatar', formData);
  return response?.data?.data || {};
};

export const deleteMyAvatar = async () => {
  const response = await api.delete('/profiles/me/avatar');
  return response?.data?.data || {};
};
