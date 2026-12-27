import User from '../models/User.js';
import AppError from '../utils/appError.js';
import { deleteCloudinaryAsset, uploadProfileImage } from './cloudinaryService.js';

export const serializePublicProfile = (user, viewerId = null) => {
  if (!user) {
    return null;
  }

  const followersArray = Array.isArray(user.followers) ? user.followers : [];
  const followingArray = Array.isArray(user.following) ? user.following : [];
  const viewerIdStr = viewerId ? String(viewerId) : '';
  const isSelf = Boolean(viewerIdStr && user._id.toString() === viewerIdStr);
  const isFollowing =
    viewerIdStr && !isSelf
      ? followersArray.some((id) => id && id.toString() === viewerIdStr)
      : false;

  return {
    _id: user._id.toString(),
    name: user.name,
    username: user.username,
    bio: user.bio || '',
    profileImage: {
      url: user.profileImage?.url || '',
    },
    followersCount: followersArray.length,
    followingCount: followingArray.length,
    isFollowing,
    createdAt: user.createdAt,
  };
};

export const getProfileByUsername = async (normalizedUsername, viewerId = null) => {
  const user = await User.findOne({ username: normalizedUsername }).select(
    'name username bio profileImage.url followers following createdAt'
  );

  if (!user) {
    throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
  }

  return serializePublicProfile(user, viewerId);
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

export const replaceOwnAvatar = async (userId, validatedImage, deps = {}) => {
  const uploadFn = deps.uploadProfileImage || uploadProfileImage;
  const deleteFn = deps.deleteCloudinaryAsset || deleteCloudinaryAsset;

  if (!validatedImage?.buffer) {
    throw new AppError('Please select a profile image to upload.', 400, 'AVATAR_REQUIRED');
  }

  // Select profileImage.publicId strictly server-side for old-asset cleanup; never serialize it
  const existingUser = await User.findById(userId).select(
    'name username bio profileImage.url profileImage.publicId followers following createdAt'
  );

  if (!existingUser) {
    throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
  }

  const previousPublicId = existingUser.profileImage?.publicId || '';

  // 1. Upload the new image first; DB stays untouched if upload fails
  const uploaded = await uploadFn(validatedImage.buffer);

  // 2. Persist the new avatar in MongoDB before deleting the previous asset
  let updatedUser;
  try {
    updatedUser = await User.findByIdAndUpdate(
      existingUser._id,
      {
        $set: {
          profileImage: {
            url: uploaded.url,
            publicId: uploaded.publicId,
          },
        },
      },
      { returnDocument: 'after', runValidators: true }
    ).select('name username bio profileImage.url followers following createdAt');

    if (!updatedUser) {
      throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
    }
  } catch (dbError) {
    // Compensating cleanup so failed DB updates do not orphan the newly uploaded avatar
    try {
      await deleteFn(uploaded.publicId);
    } catch (cleanupError) {
      console.warn(
        'Failed to clean up newly uploaded avatar after DB error:',
        cleanupError?.message || 'Unknown error'
      );
    }
    throw dbError;
  }

  // 3. Best-effort cleanup of the previous avatar only after MongoDB confirms the replacement
  let mediaCleanupPending = false;
  if (previousPublicId && previousPublicId !== uploaded.publicId) {
    try {
      const cleanupResult = await deleteFn(previousPublicId);
      if (cleanupResult && cleanupResult.ok === false) {
        mediaCleanupPending = true;
        console.warn('Previous profile image cleanup did not complete cleanly.');
      }
    } catch (cleanupError) {
      mediaCleanupPending = true;
      console.warn(
        'Failed to delete previous profile image during replacement:',
        cleanupError?.message || 'Unknown error'
      );
    }
  }

  return {
    user: serializePublicProfile(updatedUser),
    ...(mediaCleanupPending ? { mediaCleanupPending: true } : {}),
  };
};

export const removeOwnAvatar = async (userId, deps = {}) => {
  const deleteFn = deps.deleteCloudinaryAsset || deleteCloudinaryAsset;

  const existingUser = await User.findById(userId).select(
    'name username bio profileImage.url profileImage.publicId followers following createdAt'
  );

  if (!existingUser) {
    throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
  }

  const previousPublicId = existingUser.profileImage?.publicId || '';

  // 1. Clear profileImage in MongoDB first
  const updatedUser = await User.findByIdAndUpdate(
    existingUser._id,
    {
      $set: {
        profileImage: {
          url: '',
          publicId: '',
        },
      },
    },
    { returnDocument: 'after', runValidators: true }
  ).select('name username bio profileImage.url followers following createdAt');

  if (!updatedUser) {
    throw new AppError('User profile not found.', 404, 'USER_NOT_FOUND');
  }

  // 2. Best-effort Cloudinary cleanup; never restore deleted profile image if cleanup fails
  let mediaCleanupPending = false;
  if (previousPublicId) {
    try {
      const cleanupResult = await deleteFn(previousPublicId);
      if (cleanupResult && cleanupResult.ok === false) {
        mediaCleanupPending = true;
        console.warn('Removed profile image cleanup did not complete cleanly.');
      }
    } catch (cleanupError) {
      mediaCleanupPending = true;
      console.warn(
        'Failed to delete removed profile image from Cloudinary:',
        cleanupError?.message || 'Unknown error'
      );
    }
  }

  return {
    user: serializePublicProfile(updatedUser),
    ...(mediaCleanupPending ? { mediaCleanupPending: true } : {}),
  };
};
