import bcrypt from 'bcrypt';
import User from '../models/User.js';
import env from '../config/env.js';
import AppError from '../utils/appError.js';
import { signAuthToken } from '../utils/tokenUtils.js';

let dummyHashPromise = null;
const getDummyHash = () => {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash('postearn-dummy-password-for-timing-safety', env.bcryptRounds);
  }
  return dummyHashPromise;
};

export const sanitizeUser = (user) => {
  if (!user) {
    return null;
  }

  return {
    _id: user._id.toString(),
    name: user.name,
    username: user.username,
    email: user.email,
    bio: user.bio || '',
    profileImage: {
      url: user.profileImage?.url || '',
    },
    followersCount: Array.isArray(user.followers) ? user.followers.length : 0,
    followingCount: Array.isArray(user.following) ? user.following.length : 0,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

const mapDuplicateKeyError = (error) => {
  const keyPattern = error?.keyPattern || {};
  const keyValue = error?.keyValue || {};

  if ('email' in keyPattern || 'email' in keyValue) {
    return new AppError('An account with this email already exists.', 409, 'DUPLICATE_EMAIL');
  }
  if ('username' in keyPattern || 'username' in keyValue) {
    return new AppError('This username is already taken.', 409, 'DUPLICATE_USERNAME');
  }
  return new AppError('A record with this unique value already exists.', 409, 'DUPLICATE_KEY');
};

export const registerUser = async ({ name, username, email, password }) => {
  const existingUser = await User.findOne({
    $or: [{ email }, { username }],
  }).lean();

  if (existingUser) {
    if (existingUser.email === email) {
      throw new AppError('An account with this email already exists.', 409, 'DUPLICATE_EMAIL');
    }
    throw new AppError('This username is already taken.', 409, 'DUPLICATE_USERNAME');
  }

  const hashedPassword = await bcrypt.hash(password, env.bcryptRounds);

  let createdUser;
  try {
    createdUser = await User.create({
      name,
      username,
      email,
      password: hashedPassword,
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw mapDuplicateKeyError(error);
    }
    throw error;
  }

  const token = signAuthToken(createdUser._id);
  return {
    user: sanitizeUser(createdUser),
    token,
  };
};

export const loginUser = async ({ identifier, password }) => {
  const query = identifier.includes('@') ? { email: identifier } : { username: identifier };
  const user = await User.findOne(query).select('+password');

  if (!user) {
    // Perform dummy comparison to reduce user-enumeration timing differences
    await bcrypt.compare(password, await getDummyHash());
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordMatch = await bcrypt.compare(password, user.password);
  if (!isPasswordMatch) {
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  const token = signAuthToken(user._id);
  return {
    user: sanitizeUser(user),
    token,
  };
};
