import User from '../models/User.js';
import AppError from '../utils/appError.js';

export const serializePublicProfile = (user) => {
  if (!user) {
    return null;
  }

  return {
    _id: user._id.toString(),
    name: user.name,
    username: user.username,
    bio: user.bio || '',
    profileImage: {
      url: user.profileImage?.url || '',
    },
    followersCount: Array.isArray(user.followers) ? user.followers.length : 0,
    followingCount: Array.isArray(user.following) ? user.following.length : 0,
    createdAt: user.createdAt,
  };
};

export const getProfileByUsername = async (normalizedUsername) => {
  const user = await User.findOne({ username: normalizedUsername }).select(
    'name username bio profileImage.url followers following createdAt'
  );

  if (!user) {
    throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
  }

  return serializePublicProfile(user);
};

export const getOwnProfile = async (userId) => {
  const user = await User.findById(userId).select(
    'name username bio profileImage.url followers following createdAt'
  );

  if (!user) {
    throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
  }

  return serializePublicProfile(user);
};

export const updateOwnProfile = async (userId, updates) => {
  const user = await User.findById(userId).select(
    'name username bio profileImage.url followers following createdAt'
  );

  if (!user) {
    throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
  }

  if (Object.hasOwn(updates, 'username') && updates.username !== user.username) {
    const existing = await User.findOne({
      username: updates.username,
      _id: { $ne: user._id },
    }).lean();

    if (existing) {
      throw new AppError('This username is already taken.', 409, 'DUPLICATE_USERNAME');
    }
  }

  // Explicit allowlisted field assignment — never pass req.body directly to Mongoose
  if (Object.hasOwn(updates, 'name')) {
    user.name = updates.name;
  }
  if (Object.hasOwn(updates, 'username')) {
    user.username = updates.username;
  }
  if (Object.hasOwn(updates, 'bio')) {
    user.bio = updates.bio;
  }

  try {
    await user.save();
  } catch (error) {
    if (error?.code === 11000 && ('username' in (error.keyPattern || {}) || 'username' in (error.keyValue || {}))) {
      throw new AppError('This username is already taken.', 409, 'DUPLICATE_USERNAME');
    }
    throw error;
  }

  return serializePublicProfile(user);
};
