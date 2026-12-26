import crypto from 'node:crypto';
import env from '../config/env.js';
import AppError from '../utils/appError.js';
import { CSRF_COOKIE_NAME } from '../utils/cookieUtils.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const CSRF_TOKEN_HEX_REGEX = /^[a-f0-9]{64}$/i;

const extractOriginFromReferer = (referer) => {
  if (!referer) {
    return '';
  }
  try {
    return new URL(referer).origin;
  } catch {
    return '';
  }
};

export const validateOrigin = (req, _res, next) => {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const originHeader = req.get('Origin') || extractOriginFromReferer(req.get('Referer'));
  const normalizedOrigin = originHeader ? originHeader.replace(/\/$/, '') : '';

  if (!normalizedOrigin || !env.allowedOrigins.includes(normalizedOrigin)) {
    return next(
      new AppError(
        'Request origin is missing or not allowed.',
        403,
        'UNTRUSTED_ORIGIN'
      )
    );
  }

  return next();
};

export const verifyCsrfToken = (req, _res, next) => {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.get('X-CSRF-Token');

  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    !CSRF_TOKEN_HEX_REGEX.test(cookieToken) ||
    !CSRF_TOKEN_HEX_REGEX.test(headerToken)
  ) {
    return next(new AppError('Invalid or missing CSRF token.', 403, 'INVALID_CSRF_TOKEN'));
  }

  const cookieBuf = Buffer.from(cookieToken, 'hex');
  const headerBuf = Buffer.from(headerToken, 'hex');

  if (cookieBuf.length !== headerBuf.length || !crypto.timingSafeEqual(cookieBuf, headerBuf)) {
    return next(new AppError('Invalid or missing CSRF token.', 403, 'INVALID_CSRF_TOKEN'));
  }

  return next();
};
