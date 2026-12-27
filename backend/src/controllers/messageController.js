import {
  getConversationHistory,
  getOrCreateDirectConversation,
  getTotalUnreadCount,
  listUserConversations,
  markConversationAsRead,
  sendDirectMessage,
} from '../services/messageService.js';
import {
  validateConversationIdParam,
  validateConversationsQuery,
  validateCreateConversationInput,
  validateMessagesQuery,
  validateSendMessageInput,
} from '../utils/messageValidators.js';

export const listConversations = async (req, res, next) => {
  try {
    const { limit } = validateConversationsQuery(req.query);
    const result = await listUserConversations({ userId: req.userId, limit });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const createOrGetConversation = async (req, res, next) => {
  try {
    const { recipientId } = validateCreateConversationInput(req.body);
    const result = await getOrCreateDirectConversation({
      userId: req.userId,
      recipientId,
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const listMessages = async (req, res, next) => {
  try {
    const conversationId = validateConversationIdParam(req.params.conversationId);
    const { limit, cursor } = validateMessagesQuery(req.query);
    const result = await getConversationHistory({
      userId: req.userId,
      conversationId,
      limit,
      cursor,
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const sendMessage = async (req, res, next) => {
  try {
    const conversationId = validateConversationIdParam(req.params.conversationId);
    const { text, clientMessageId } = validateSendMessageInput(req.body);
    // Sender identity derived exclusively from authenticated req.userId
    const result = await sendDirectMessage({
      userId: req.userId,
      conversationId,
      text,
      clientMessageId,
    });
    res.status(result.duplicate ? 200 : 201).json({
      success: true,
      data: { message: result.message },
    });
  } catch (error) {
    next(error);
  }
};

export const markRead = async (req, res, next) => {
  try {
    const conversationId = validateConversationIdParam(req.params.conversationId);
    const result = await markConversationAsRead({
      userId: req.userId,
      conversationId,
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const getUnreadCount = async (req, res, next) => {
  try {
    const result = await getTotalUnreadCount({ userId: req.userId });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};
