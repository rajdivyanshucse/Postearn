import { Router } from 'express';
import {
  getMyProfile,
  getPublicProfile,
  removeMyAvatar,
  updateMyProfile,
  uploadMyAvatar,
} from '../controllers/profileController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateOrigin, verifyCsrfToken } from '../middleware/csrfMiddleware.js';
import { handleAvatarUpload } from '../middleware/uploadMiddleware.js';

const router = Router();

// Register /me routes before /:username so "me" is never matched as a username parameter
router.get('/me', requireAuth, getMyProfile);
router.patch('/me', validateOrigin, verifyCsrfToken, requireAuth, updateMyProfile);
router.post('/me/avatar', validateOrigin, verifyCsrfToken, requireAuth, handleAvatarUpload, uploadMyAvatar);
router.delete('/me/avatar', validateOrigin, verifyCsrfToken, requireAuth, removeMyAvatar);
router.get('/:username', requireAuth, getPublicProfile);

export default router;
