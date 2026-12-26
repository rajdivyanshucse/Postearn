import { Router } from 'express';
import { createPostHandler } from '../controllers/postController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateOrigin, verifyCsrfToken } from '../middleware/csrfMiddleware.js';
import { handlePostImageUpload } from '../middleware/uploadMiddleware.js';

export const createPostRouter = (deps = {}) => {
  const router = Router();

  // Order enforces origin, CSRF, and auth BEFORE buffering up to 5 MB multipart uploads
  router.post(
    '/',
    validateOrigin,
    verifyCsrfToken,
    requireAuth,
    handlePostImageUpload,
    createPostHandler(deps)
  );

  return router;
};

export default createPostRouter();
