import mongoose from 'mongoose';

const { Schema } = mongoose;

export const RESERVED_USERNAMES = Object.freeze([
  'admin',
  'api',
  'discover',
  'edit',
  'feed',
  'login',
  'me',
  'profile',
  'search',
  'settings',
  'signup',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_REGEX = /^[a-z0-9_]+$/;
const HTTPS_URL_REGEX = /^https:\/\/.+/;

const imageSchema = new Schema(
  {
    url: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(value) {
          return value === '' || HTTPS_URL_REGEX.test(value);
        },
        message: 'Profile image URL must be a valid HTTPS URL.',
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

const noSelfReference = (fieldLabel) => ({
  validator(ids) {
    if (!Array.isArray(ids) || !this._id) {
      return true;
    }
    const selfId = this._id.toString();
    return !ids.some((id) => id && id.toString() === selfId);
  },
  message: `A user cannot reference themselves in ${fieldLabel}.`,
});

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters long.'],
      maxlength: [60, 'Name must be at most 60 characters long.'],
    },
    username: {
      type: String,
      required: [true, 'Username is required.'],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: [3, 'Username must be at least 3 characters long.'],
      maxlength: [30, 'Username must be at most 30 characters long.'],
      match: [USERNAME_REGEX, 'Username may contain only lowercase letters, numbers, and underscores.'],
      validate: {
        validator(value) {
          return !RESERVED_USERNAMES.includes(value);
        },
        message: 'This username is reserved and cannot be used.',
      },
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: [254, 'Email must be at most 254 characters long.'],
      match: [EMAIL_REGEX, 'Please provide a valid email address.'],
    },
    password: {
      type: String,
      required: [true, 'Password is required.'],
      minlength: [8, 'Password must be at least 8 characters long.'],
      maxlength: [128, 'Password exceeds maximum allowed length.'],
      select: false,
    },
    profileImage: {
      type: imageSchema,
      default: () => ({ url: '', publicId: '' }),
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [200, 'Bio must be at most 200 characters long.'],
      default: '',
    },
    followers: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
      validate: noSelfReference('followers'),
    },
    following: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
      validate: noSelfReference('following'),
    },
  },
  {
    collection: 'users',
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.password;
        return ret;
      },
    },
  }
);

// Justified index for paginated newest-users discovery (GET /api/users)
// Unique indexes on `email` and `username` are created from field-level `unique: true`
userSchema.index({ createdAt: -1 });

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;
