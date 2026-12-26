import { Router } from 'express';
import { findPosts, findUsers } from '../controllers/searchController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/users', requireAuth, findUsers);
router.get('/posts', requireAuth, findPosts);

export default router;
