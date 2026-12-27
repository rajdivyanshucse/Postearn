import mongoose from 'mongoose';

const { Schema } = mongoose;

export const buildParticipantKey = (userIdA, userIdB) => {
  const pair = [String(userIdA), String(userIdB)].sort();
  return `${pair[0]}:${pair[1]}`;
};

const lastMessageSchema = new Schema(
  {
    messageId: {
      type: Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },
    sender: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    text: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    createdAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const conversationSchema = new Schema(
  {
    participants: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
      required: true,
      validate: {
        validator(ids) {
          if (!Array.isArray(ids) || ids.length !== 2) {
            return false;
          }
          return ids[0].toString() !== ids[1].toString();
        },
        message: 'A direct conversation must have exactly two distinct participants.',
      },
    },
    // Canonical sorted "<idA>:<idB>" key guarantees one unique 1-to-1 conversation at DB level
    participantKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      immutable: true,
    },
    lastMessage: {
      type: lastMessageSchema,
      default: () => ({ messageId: null, sender: null, text: '', createdAt: null }),
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'conversations',
    timestamps: true,
  }
);

// Fast inbox listing sorted by most recent activity for a participant
conversationSchema.index({ participants: 1, lastMessageAt: -1 });

const Conversation = mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema);

export default Conversation;
