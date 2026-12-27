import api from './api.js';

export const DEFAULT_MESSAGES_LIMIT = 20;
export const MAX_MESSAGE_LENGTH = 2000;

export const getConversationsRequest = async ({ limit = 30 } = {}) => {
  const response = await api.get('/messages/conversations', { params: { limit } });
  return response?.data?.data || { conversations: [] };
};

export const createOrGetConversationRequest = async (recipientId) => {
  const response = await api.post('/messages/conversations', { recipientId });
  return response?.data?.data || {};
};

export const getMessagesRequest = async (
  conversationId,
  { limit = DEFAULT_MESSAGES_LIMIT, cursor = null } = {}
) => {
  const params = { limit };
  if (cursor) {
    params.cursor = cursor;
  }
  const response = await api.get(
    `/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
    { params }
  );
  return (
    response?.data?.data || {
      messages: [],
      pagination: { limit, hasMore: false, nextCursor: null },
    }
  );
};

export const sendMessageRequest = async (conversationId, { text, clientMessageId }) => {
  const payload = { text: text.trim() };
  if (clientMessageId) {
    payload.clientMessageId = clientMessageId;
  }
  const response = await api.post(
    `/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
    payload
  );
  return response?.data?.data || {};
};

export const markConversationReadRequest = async (conversationId) => {
  const response = await api.patch(
    `/messages/conversations/${encodeURIComponent(conversationId)}/read`
  );
  return response?.data?.data || {};
};

export const getUnreadCountRequest = async () => {
  const response = await api.get('/messages/unread-count');
  return response?.data?.data || { unreadCount: 0 };
};
