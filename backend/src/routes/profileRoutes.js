import { Router } from 'express';
import {
  getMyProfile,
  getPublicProfile,
  updateMyProfile,
} from '../controllers/profileController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateOrigin, verifyCsrfToken } from '../middleware/csrfMiddleware.js';

const router = Router();

// Register /me routes before /:username so "me" is never matched as a username parameter
router.get('/me', requireAuth, getMyProfile);
router.patch('/me', validateOrigin, verifyCsrfToken, requireAuth, updateMyProfile);
router.get('/:username', requireAuth, getPublicProfile);

export default router;
