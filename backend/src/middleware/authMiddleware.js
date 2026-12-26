import User from '../models/User.js';
import AppError from '../utils/appError.js';
import { verifyAuthToken } from '../utils/tokenUtils.js';
import { AUTH_COOKIE_NAME, clearAuthCookie } from '../utils/cookieUtils.js';
import { sanitizeUser } from '../services/authService.js';

export const requireAuth = async (req, res, next) => {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];

    if (!token) {
      throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
    }

    const { userId } = verifyAuthToken(token);

    const user = await User.findById(userId);
    if (!user) {
      clearAuthCookie(res);
      throw new AppError('Account no longer exists. Please log in again.', 401, 'AUTH_REQUIRED');
    }

    // Attach sanitized user identity — never trust user IDs from request bodies
    req.user = sanitizeUser(user);
    req.userId = user._id.toString();
    return next();
  } catch (error) {
    if (error.code === 'TOKEN_EXPIRED' || error.code === 'INVALID_TOKEN') {
      clearAuthCookie(res);
    }
    return next(error);
  }
};
