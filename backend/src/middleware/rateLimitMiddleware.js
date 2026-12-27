import rateLimit from 'express-rate-limit';

export const createRegisterLimiter = (options = {}) =>
  rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000, // 15 minutes
    max: options.max ?? 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many registration attempts. Please try again later.',
      },
    },
  });

export const createLoginLimiter = (options = {}) =>
  rateLimit({
    windowMs: options.windowMs ?? 15 * 60 * 1000, // 15 minutes
    max: options.max ?? 8, // Stricter limit for repeated failed login attempts
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many failed login attempts. Please try again later.',
      },
    },
  });

export const createMessageLimiter = (options = {}) =>
  rateLimit({
    windowMs: options.windowMs ?? 60 * 1000, // 1 minute
    max: options.max ?? 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many messages sent. Please slow down and try again shortly.',
      },
    },
  });

export const registerLimiter = createRegisterLimiter();
export const loginLimiter = createLoginLimiter();
export const messageLimiter = createMessageLimiter();
