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

export const registerLimiter = createRegisterLimiter();
export const loginLimiter = createLoginLimiter();
