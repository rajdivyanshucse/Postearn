import mongoose from 'mongoose';

const { Schema } = mongoose;

const HTTPS_URL_REGEX = /^https:\/\/.+/;

const postImageSchema = new Schema(
  {
    url: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(value) {
          return value === '' || HTTPS_URL_REGEX.test(value);
        },
        message: 'Post image URL must be a valid HTTPS URL.',
      },
    },
    publicId: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

const replySchema = new Schema(
  {
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reply author is required.'],
    },
    text: {
      type: String,
      required: [true, 'Reply text is required.'],
      trim: true,
      minlength: [1, 'Reply text cannot be empty.'],
      maxlength: [500, 'Reply text must be at most 500 characters long.'],
    },
  },
  {
    _id: true,
    timestamps: true,
  }
);

const commentSchema = new Schema(
  {
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Comment author is required.'],
    },
    text: {
      type: String,
      required: [true, 'Comment text is required.'],
      trim: true,
      minlength: [1, 'Comment text cannot be empty.'],
      maxlength: [500, 'Comment text must be at most 500 characters long.'],
    },
    replies: {
      type: [replySchema],
      default: [],
    },
  },
  {
    _id: true,
    timestamps: true,
  }
);

const postSchema = new Schema(
  {
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Post author is required.'],
      immutable: true,
    },
    content: {
      type: String,
      trim: true,
      maxlength: [1000, 'Post content must be at most 1000 characters long.'],
      default: '',
    },
    image: {
      type: postImageSchema,
      default: () => ({ url: '', publicId: '' }),
    },
    likes: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    comments: {
      type: [commentSchema],
      default: [],
    },
  },
  {
    collection: 'posts',
    timestamps: true,
  }
);

// Approved rule: a post must contain text, an image, or both (neither may be empty simultaneously)
postSchema.pre('validate', function validatePostNotEmpty() {
  const hasContent = typeof this.content === 'string' && this.content.trim().length > 0;
  const hasImage = typeof this.image?.url === 'string' && this.image.url.trim().length > 0;

  if (!hasContent && !hasImage) {
    this.invalidate('content', 'A post must contain text, an image, or both.');
  }
});

// Global chronological feed sort with _id tie-breaker for stable cursor pagination (GET /api/posts)
postSchema.index({ createdAt: -1, _id: -1 });

// Author profile posts & Following feed (covers { author: 1 } via left-prefix rule)
postSchema.index({ author: 1, createdAt: -1 });

const Post = mongoose.models.Post || mongoose.model('Post', postSchema);

export default Post;
