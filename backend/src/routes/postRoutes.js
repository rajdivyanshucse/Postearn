import { Router } from 'express';
import {
  addComment,
  addReply,
  createPostHandler,
  deletePostHandler,
  editPost,
  getSinglePost,
  likePost,
  listComments,
  listPosts,
  listReplies,
  removeComment,
  removeReply,
  unlikePost,
} from '../controllers/postController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateOrigin, verifyCsrfToken } from '../middleware/csrfMiddleware.js';
import { handlePostImageUpload } from '../middleware/uploadMiddleware.js';

export const createPostRouter = (deps = {}) => {
  const router = Router();

  // Phase 10: Authenticated cursor-paginated global feed
  router.get('/', requireAuth, listPosts);

  // Phase 16: Single post read, owner edit, and owner delete
  router.get('/:postId', requireAuth, getSinglePost);
  router.patch('/:postId', validateOrigin, verifyCsrfToken, requireAuth, editPost);
  router.delete('/:postId', validateOrigin, verifyCsrfToken, requireAuth, deletePostHandler(deps));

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

  // Phase 24: Embedded one-level comment replies endpoints
  router.get('/:postId/comments/:commentId/replies', requireAuth, listReplies);
  router.post(
    '/:postId/comments/:commentId/replies',
    validateOrigin,
    verifyCsrfToken,
    requireAuth,
    addReply
  );
  router.delete(
    '/:postId/comments/:commentId/replies/:replyId',
    validateOrigin,
    verifyCsrfToken,
    requireAuth,
    removeReply
  );

  return router;
};

export default createPostRouter();
