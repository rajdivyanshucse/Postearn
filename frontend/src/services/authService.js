import api, { fetchCsrfToken, setStoredCsrfToken } from './api.js';

export const getCsrfToken = (forceRefresh = false) => fetchCsrfToken(forceRefresh);

export const registerRequest = async ({ name, username, email, password }) => {
  const response = await api.post('/auth/register', {
    name: name.trim(),
    username: username.trim().toLowerCase(),
    email: email.trim().toLowerCase(),
    password,
  });
  const data = response?.data?.data || {};
  if (data.csrfToken) {
    setStoredCsrfToken(data.csrfToken);
  }
  return data;
};

export const loginRequest = async ({ identifier, password }) => {
  const response = await api.post('/auth/login', {
    identifier: identifier.trim(),
    password,
  });
  const data = response?.data?.data || {};
  if (data.csrfToken) {
    setStoredCsrfToken(data.csrfToken);
  }
  return data;
};

export const getMeRequest = async () => {
  const response = await api.get('/auth/me');
  return response?.data?.data || {};
};

export const logoutRequest = async () => {
  const response = await api.post('/auth/logout');
  const data = response?.data?.data || {};
  if (data.csrfToken) {
    setStoredCsrfToken(data.csrfToken);
  }
  return data;
};
