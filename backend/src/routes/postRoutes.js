import { Router } from 'express';
import {
  addComment,
  createPostHandler,
  likePost,
  listComments,
  listPosts,
  removeComment,
  unlikePost,
} from '../controllers/postController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateOrigin, verifyCsrfToken } from '../middleware/csrfMiddleware.js';
import { handlePostImageUpload } from '../middleware/uploadMiddleware.js';

export const createPostRouter = (deps = {}) => {
  const router = Router();

  // Phase 10: Authenticated cursor-paginated global feed
  router.get('/', requireAuth, listPosts);

  // Order enforces origin, CSRF, and auth BEFORE buffering up to 5 MB multipart uploads
  router.post(
    '/',
    validateOrigin,
    verifyCsrfToken,
    requireAuth,
    handlePostImageUpload,
    createPostHandler(deps)
  );

  // Phase 11: Idempotent atomic like & unlike endpoints
  router.post('/:postId/like', validateOrigin, verifyCsrfToken, requireAuth, likePost);
  router.delete('/:postId/like', validateOrigin, verifyCsrfToken, requireAuth, unlikePost);

  // Phase 12: Embedded comments endpoints
  router.get('/:postId/comments', requireAuth, listComments);
  router.post('/:postId/comments', validateOrigin, verifyCsrfToken, requireAuth, addComment);
  router.delete(
    '/:postId/comments/:commentId',
    validateOrigin,
    verifyCsrfToken,
    requireAuth,
    removeComment
  );

  return router;
};

export default createPostRouter();
