import { Router } from 'express';
import {
  createOrGetConversation,
  getUnreadCount,
  listConversations,
  listMessages,
  markRead,
  sendMessage,
} from '../controllers/messageController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validateOrigin, verifyCsrfToken } from '../middleware/csrfMiddleware.js';
import { messageLimiter } from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.get('/unread-count', requireAuth, getUnreadCount);
router.get('/conversations', requireAuth, listConversations);
router.post(
  '/conversations',
  validateOrigin,
  verifyCsrfToken,
  requireAuth,
  createOrGetConversation
);
router.get('/conversations/:conversationId/messages', requireAuth, listMessages);
router.post(
  '/conversations/:conversationId/messages',
  validateOrigin,
  verifyCsrfToken,
  requireAuth,
  messageLimiter,
  sendMessage
);
router.patch(
  '/conversations/:conversationId/read',
  validateOrigin,
  verifyCsrfToken,
  requireAuth,
  markRead
);

export default router;
