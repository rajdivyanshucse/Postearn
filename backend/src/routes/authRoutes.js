import { Router } from 'express';
import { getCsrfToken, getMe, login, logout, register } from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateOrigin, verifyCsrfToken } from '../middleware/csrfMiddleware.js';
import { loginLimiter, registerLimiter } from '../middleware/rateLimitMiddleware.js';

export const createAuthRouter = (options = {}) => {
  const router = Router();
  const activeRegisterLimiter = options.registerLimiter || registerLimiter;
  const activeLoginLimiter = options.loginLimiter || loginLimiter;

  // Issues double-submit CSRF token cookie + JSON copy for same-origin Axios header
  router.get('/csrf-token', getCsrfToken);

  router.post('/register', validateOrigin, verifyCsrfToken, activeRegisterLimiter, register);
  router.post('/login', validateOrigin, verifyCsrfToken, activeLoginLimiter, login);
  router.get('/me', requireAuth, getMe);
  router.post('/logout', validateOrigin, verifyCsrfToken, logout);

  return router;
};

export default createAuthRouter();
