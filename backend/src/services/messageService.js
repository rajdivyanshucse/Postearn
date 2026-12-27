import mongoose from 'mongoose';
import Conversation, { buildParticipantKey } from '../models/Conversation.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import AppError from '../utils/appError.js';
import { encodeMessageCursor } from '../utils/messageValidators.js';

const serializeParticipant = (user) => {
  if (!user || !user._id) {
    return {
      _id: null,
      name: 'Deleted User',
      username: 'deleted',
      profileImage: { url: '' },
    };
  }
  return {
    _id: user._id.toString(),
    name: user.name,
    username: user.username,
    profileImage: { url: user.profileImage?.url || '' },
  };
};

const serializeMessage = (doc, currentUserId) => {
  const currentIdStr = currentUserId ? String(currentUserId) : '';
  const senderIdStr = doc.sender?._id ? doc.sender._id.toString() : String(doc.sender);
  const readBy = Array.isArray(doc.readBy) ? doc.readBy.map((id) => String(id)) : [];
  const isRead =
    senderIdStr === currentIdStr
      ? readBy.some((id) => id !== currentIdStr)
      : readBy.includes(currentIdStr);

  return {
    _id: doc._id.toString(),
    conversationId: doc.conversation.toString(),
    sender: senderIdStr,
    text: doc.text,
    isOwn: senderIdStr === currentIdStr,
    isRead,
    createdAt: doc.createdAt,
  };
};

const serializeConversation = (conv, currentUserId, unreadCount = 0) => {
  const currentIdStr = String(currentUserId);
  const participants = Array.isArray(conv.participants) ? conv.participants : [];
  const otherRaw = participants.find(
    (p) => p && (p._id ? p._id.toString() : String(p)) !== currentIdStr
  );

  const hasLastMessage = Boolean(conv.lastMessage?.messageId && conv.lastMessage?.text);

  return {
    _id: conv._id.toString(),
    otherUser: serializeParticipant(otherRaw),
    lastMessage: hasLastMessage
      ? {
          _id: conv.lastMessage.messageId.toString(),
          sender: conv.lastMessage.sender ? conv.lastMessage.sender.toString() : null,
          text: conv.lastMessage.text,
          createdAt: conv.lastMessage.createdAt,
        }
      : null,
    lastMessageAt: conv.lastMessageAt || conv.updatedAt || conv.createdAt,
    unreadCount,
    createdAt: conv.createdAt,
  };
};

const assertConversationMember = async (conversationId, userId) => {
  const conv = await Conversation.findById(conversationId)
    .select('_id participants lastMessage lastMessageAt createdAt updatedAt')
    .populate('participants', 'name username profileImage.url')
    .lean();

  if (!conv) {
    throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
  }

  const userIdStr = String(userId);
  const isMember = Array.isArray(conv.participants)
    ? conv.participants.some((p) => p && (p._id ? p._id.toString() : String(p)) === userIdStr)
    : false;

  if (!isMember) {
    throw new AppError('You are not a participant in this conversation.', 403, 'FORBIDDEN');
  }

  return conv;
};

export const listUserConversations = async ({ userId, limit }) => {
  const userObjectId = new mongoose.Types.ObjectId(String(userId));

  const conversations = await Conversation.find({ participants: userObjectId })
    .sort({ lastMessageAt: -1, _id: -1 })
    .limit(limit)
    .select('_id participants lastMessage lastMessageAt createdAt updatedAt')
    .populate('participants', 'name username profileImage.url')
    .lean();

  if (conversations.length === 0) {
    return { conversations: [] };
  }

  // Single aggregation eliminates N+1 unread queries across the inbox
  const conversationIds = conversations.map((c) => c._id);
  const unreadRows = await Message.aggregate([
    {
      $match: {
        conversation: { $in: conversationIds },
        sender: { $ne: userObjectId },
        readBy: { $ne: userObjectId },
      },
    },
    {
      $group: {
        _id: '$conversation',
        count: { $sum: 1 },
      },
    },
  ]);

  const unreadMap = new Map(unreadRows.map((row) => [row._id.toString(), row.count]));

  return {
    conversations: conversations.map((conv) =>
      serializeConversation(conv, userObjectId, unreadMap.get(conv._id.toString()) || 0)
    ),
  };
};

export const getOrCreateDirectConversation = async ({ userId, recipientId }) => {
  const userIdStr = String(userId);
  const recipientIdStr = String(recipientId);

  if (userIdStr === recipientIdStr) {
    throw new AppError('You cannot start a conversation with yourself.', 400, 'SELF_MESSAGE_NOT_ALLOWED');
  }

  const recipient = await User.findById(recipientId)
    .select('_id name username profileImage.url')
    .lean();

  if (!recipient) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  const sortedParticipants = [userIdStr, recipientIdStr]
    .sort()
    .map((id) => new mongoose.Types.ObjectId(id));
  const participantKey = buildParticipantKey(userIdStr, recipientIdStr);

  // Atomic upsert guarantees one unique conversation even under simultaneous creation requests
  let conversation;
  try {
    conversation = await Conversation.findOneAndUpdate(
      { participantKey },
      {
        $setOnInsert: {
          participants: sortedParticipants,
          participantKey,
          lastMessageAt: new Date(),
        },
      },
      { upsert: true, returnDocument: 'after' }
    )
      .select('_id participants lastMessage lastMessageAt createdAt updatedAt')
      .populate('participants', 'name username profileImage.url')
      .lean();
  } catch (error) {
    if (error?.code === 11000) {
      conversation = await Conversation.findOne({ participantKey })
        .select('_id participants lastMessage lastMessageAt createdAt updatedAt')
        .populate('participants', 'name username profileImage.url')
        .lean();
    } else {
      throw error;
    }
  }

  const unreadCount = await Message.countDocuments({
    conversation: conversation._id,
    sender: { $ne: new mongoose.Types.ObjectId(userIdStr) },
    readBy: { $ne: new mongoose.Types.ObjectId(userIdStr) },
  });

  return {
    conversation: serializeConversation(conversation, userIdStr, unreadCount),
  };
};

export const getConversationHistory = async ({ userId, conversationId, limit, cursor }) => {
  const conversation = await assertConversationMember(conversationId, userId);
  const convObjectId = new mongoose.Types.ObjectId(String(conversationId));

  const filter = cursor
    ? {
        conversation: convObjectId,
        $or: [
          { createdAt: { $lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
        ],
      }
    : { conversation: convObjectId };

  // Fetch newest-first (matching index), slice limit + 1, then reverse for chronological display
  const docs = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .select('_id conversation sender text readBy createdAt')
    .lean();

  const hasMore = docs.length > limit;
  const pageDocsDesc = hasMore ? docs.slice(0, limit) : docs;
  const oldestDoc = hasMore ? pageDocsDesc[pageDocsDesc.length - 1] : null;
  const nextCursor = oldestDoc ? encodeMessageCursor(oldestDoc.createdAt, oldestDoc._id) : null;

  // Return chronologically (oldest -> newest within this page)
  const messagesAsc = [...pageDocsDesc].reverse().map((doc) => serializeMessage(doc, userId));

  return {
    conversation: serializeConversation(conversation, userId, 0),
    messages: messagesAsc,
    pagination: {
      limit,
      hasMore,
      nextCursor,
    },
  };
};

export const sendDirectMessage = async ({ userId, conversationId, text, clientMessageId }) => {
  await assertConversationMember(conversationId, userId);
  const userObjectId = new mongoose.Types.ObjectId(String(userId));
  const convObjectId = new mongoose.Types.ObjectId(String(conversationId));

  // If clientMessageId already exists for this sender in this conversation, return it idempotently
  if (clientMessageId) {
    const existingMsg = await Message.findOne({
      conversation: convObjectId,
      sender: userObjectId,
      clientMessageId,
    })
      .select('_id conversation sender text readBy createdAt')
      .lean();

    if (existingMsg) {
      return {
        message: serializeMessage(existingMsg, userId),
        duplicate: true,
      };
    }
  }

  let created;
  try {
    created = await Message.create({
      conversation: convObjectId,
      sender: userObjectId,
      text,
      ...(clientMessageId ? { clientMessageId } : {}),
      readBy: [userObjectId],
    });
  } catch (error) {
    if (error?.code === 11000 && clientMessageId) {
      const existingMsg = await Message.findOne({
        conversation: convObjectId,
        sender: userObjectId,
        clientMessageId,
      })
        .select('_id conversation sender text readBy createdAt')
        .lean();
      if (existingMsg) {
        return {
          message: serializeMessage(existingMsg, userId),
          duplicate: true,
        };
      }
    }
    throw error;
  }

  // Update conversation preview & sort timestamp only if this message is newer/equal
  await Conversation.findOneAndUpdate(
    {
      _id: convObjectId,
      $or: [
        { lastMessageAt: { $lte: created.createdAt } },
        { lastMessageAt: null },
        { lastMessageAt: { $exists: false } },
      ],
    },
    {
      $set: {
        lastMessage: {
          messageId: created._id,
          sender: userObjectId,
          text,
          createdAt: created.createdAt,
        },
        lastMessageAt: created.createdAt,
      },
    }
  ).lean();

  return {
    message: serializeMessage(created, userId),
  };
};

export const markConversationAsRead = async ({ userId, conversationId }) => {
  await assertConversationMember(conversationId, userId);
  const userObjectId = new mongoose.Types.ObjectId(String(userId));
  const convObjectId = new mongoose.Types.ObjectId(String(conversationId));

  const updateResult = await Message.updateMany(
    {
      conversation: convObjectId,
      sender: { $ne: userObjectId },
      readBy: { $ne: userObjectId },
    },
    {
      $addToSet: { readBy: userObjectId },
    }
  );

  return {
    conversationId: convObjectId.toString(),
    markedCount: typeof updateResult?.modifiedCount === 'number' ? updateResult.modifiedCount : 0,
  };
};

export const getTotalUnreadCount = async ({ userId }) => {
  const userObjectId = new mongoose.Types.ObjectId(String(userId));

  const conversations = await Conversation.find({ participants: userObjectId })
    .select('_id')
    .lean();

  if (conversations.length === 0) {
    return { unreadCount: 0 };
  }

  const conversationIds = conversations.map((c) => c._id);
  const unreadCount = await Message.countDocuments({
    conversation: { $in: conversationIds },
    sender: { $ne: userObjectId },
    readBy: { $ne: userObjectId },
  });

  return { unreadCount };
};
