import crypto from 'node:crypto';
import env from '../config/env.js';

export const AUTH_COOKIE_NAME = 'postearn_token';
export const CSRF_COOKIE_NAME = 'postearn_csrf';
export const AUTH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const getBaseCookieOptions = () => {
  const options = {
    path: '/',
    sameSite: 'lax',
    secure: env.isProduction,
  };

  if (env.cookieDomain) {
    options.domain = env.cookieDomain;
  }

  return options;
};

export const getAuthCookieOptions = () => ({
  ...getBaseCookieOptions(),
  httpOnly: true,
  maxAge: AUTH_COOKIE_MAX_AGE_MS,
});

export const getClearAuthCookieOptions = () => ({
  ...getBaseCookieOptions(),
  httpOnly: true,
});

export const getCsrfCookieOptions = () => ({
  ...getBaseCookieOptions(),
  httpOnly: false, // Readable by same-origin frontend JS to mirror in X-CSRF-Token header
  maxAge: AUTH_COOKIE_MAX_AGE_MS,
});

export const generateCsrfToken = () => crypto.randomBytes(32).toString('hex');

export const setAuthCookie = (res, token) => {
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
};

export const clearAuthCookie = (res) => {
  res.clearCookie(AUTH_COOKIE_NAME, getClearAuthCookieOptions());
};

export const setCsrfCookie = (res, token = generateCsrfToken()) => {
  res.cookie(CSRF_COOKIE_NAME, token, getCsrfCookieOptions());
  return token;
};

export const clearCsrfCookie = (res) => {
  res.clearCookie(CSRF_COOKIE_NAME, {
    ...getBaseCookieOptions(),
    httpOnly: false,
  });
};
