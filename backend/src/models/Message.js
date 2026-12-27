import mongoose from 'mongoose';

const { Schema } = mongoose;

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_CLIENT_MESSAGE_ID_LENGTH = 64;

const messageSchema = new Schema(
  {
    conversation: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: [true, 'Conversation reference is required.'],
      immutable: true,
    },
    sender: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Message sender is required.'],
      immutable: true,
    },
    text: {
      type: String,
      required: [true, 'Message text is required.'],
      trim: true,
      minlength: [1, 'Message text cannot be empty.'],
      maxlength: [MAX_MESSAGE_LENGTH, `Message text must be at most ${MAX_MESSAGE_LENGTH} characters long.`],
    },
    // Optional client-generated idempotency key to prevent duplicate messages on retried requests
    clientMessageId: {
      type: String,
      trim: true,
      maxlength: MAX_CLIENT_MESSAGE_ID_LENGTH,
      default: undefined,
    },
    readBy: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
  },
  {
    collection: 'messages',
    timestamps: true,
  }
);

// Zero-sort reverse chronological keyset pagination for conversation message history
messageSchema.index({ conversation: 1, createdAt: -1, _id: -1 });

// Fast unread count aggregation per conversation
messageSchema.index({ conversation: 1, sender: 1, readBy: 1 });

// Idempotency guard when client supplies clientMessageId (sparse so omitted IDs never collide)
messageSchema.index(
  { conversation: 1, sender: 1, clientMessageId: 1 },
  { unique: true, sparse: true }
);

const Message = mongoose.models.Message || mongoose.model('Message', messageSchema);

export default Message;
