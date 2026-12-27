import { Router } from 'express';
import {
  followUser,
  listFollowers,
  listFollowing,
  unfollowUser,
} from '../controllers/followController.js';
import { listUserPosts } from '../controllers/postController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateOrigin, verifyCsrfToken } from '../middleware/csrfMiddleware.js';

const router = Router();

router.post('/:userId/follow', validateOrigin, verifyCsrfToken, requireAuth, followUser);
router.delete('/:userId/follow', validateOrigin, verifyCsrfToken, requireAuth, unfollowUser);
router.get('/:userId/followers', requireAuth, listFollowers);
router.get('/:userId/following', requireAuth, listFollowing);
router.get('/:userId/posts', requireAuth, listUserPosts);

export default router;
