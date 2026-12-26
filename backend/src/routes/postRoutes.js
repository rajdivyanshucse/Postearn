import { Router } from 'express';
import { createPost } from '../controllers/postController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateOrigin, verifyCsrfToken } from '../middleware/csrfMiddleware.js';

const router = Router();

// Phase 8 scope: text-post creation only (image uploads Phase 9, public feed Phase 10)
router.post('/', validateOrigin, verifyCsrfToken, requireAuth, createPost);

export default router;
