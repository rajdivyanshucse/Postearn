import axios from 'axios';

const STATE_CHANGING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

// Stored strictly in memory — never in localStorage or sessionStorage
let csrfToken = '';
let csrfFetchPromise = null;

export const getStoredCsrfToken = () => csrfToken;

export const setStoredCsrfToken = (token) => {
  csrfToken = typeof token === 'string' ? token : '';
};

export const clearStoredCsrfToken = () => {
  csrfToken = '';
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  headers: {
    'X-Requested-With': 'XMLHttpRequest',
  },
});

export const fetchCsrfToken = async (forceRefresh = false) => {
  if (!forceRefresh && csrfToken) {
    return csrfToken;
  }

  if (!csrfFetchPromise) {
    csrfFetchPromise = api
      .get('/auth/csrf-token', { _skipCsrf: true })
      .then((response) => {
        const token = response?.data?.data?.csrfToken || '';
        setStoredCsrfToken(token);
        return token;
      })
      .finally(() => {
        csrfFetchPromise = null;
      });
  }

  return csrfFetchPromise;
};

api.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toLowerCase();

  if (STATE_CHANGING_METHODS.has(method) && !config._skipCsrf) {
    const token = await fetchCsrfToken(false);
    if (token) {
      config.headers = config.headers || {};
      config.headers['X-CSRF-Token'] = token;
    }
  }

  return config;
});

api.interceptors.response.use(
  (response) => {
    const rotatedToken = response?.data?.data?.csrfToken;
    if (typeof rotatedToken === 'string' && rotatedToken.length > 0) {
      setStoredCsrfToken(rotatedToken);
    }
    return response;
  },
  async (error) => {
    const originalRequest = error?.config;
    const errorCode = error?.response?.data?.error?.code;

    // Retry ONCE on INVALID_CSRF_TOKEN after refreshing the CSRF token (prevents infinite loops)
    if (
      originalRequest &&
      !originalRequest._csrfRetried &&
      !originalRequest._skipCsrf &&
      error?.response?.status === 403 &&
      errorCode === 'INVALID_CSRF_TOKEN'
    ) {
      originalRequest._csrfRetried = true;
      try {
        const freshToken = await fetchCsrfToken(true);
        if (freshToken) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers['X-CSRF-Token'] = freshToken;
        }
        return api.request(originalRequest);
      } catch {
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  }
);

export const extractApiError = (error, fallback = 'Something went wrong. Please try again.') => {
  const apiError = error?.response?.data?.error;
  if (apiError?.message) {
    return {
      message: apiError.message,
      code: apiError.code || 'REQUEST_ERROR',
      status: error.response.status,
      details: Array.isArray(apiError.details) ? apiError.details : [],
    };
  }

  if (error?.code === 'ERR_NETWORK' || !error?.response) {
    return {
      message: 'Unable to reach the server. Please check your connection and try again.',
      code: 'NETWORK_ERROR',
      status: 0,
      details: [],
    };
  }

  return {
    message: fallback,
    code: 'UNKNOWN_ERROR',
    status: error?.response?.status || 0,
    details: [],
  };
};

export default api;
