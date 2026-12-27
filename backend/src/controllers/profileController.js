import {
  getOwnProfile,
  getProfileByUsername,
  removeOwnAvatar,
  replaceOwnAvatar,
  updateOwnProfile,
} from '../services/profileService.js';
import {
  normalizeUsernameParam,
  validateProfileUpdateInput,
} from '../utils/profileValidators.js';

export const getMyProfile = async (req, res, next) => {
  try {
    const profile = await getOwnProfile(req.userId);
    res.status(200).json({
      success: true,
      data: {
        user: profile,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateMyProfile = async (req, res, next) => {
  try {
    const updates = validateProfileUpdateInput(req.body);
    const profile = await updateOwnProfile(req.userId, updates);
    res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      data: {
        user: profile,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const uploadAvatarHandler = (deps = {}) => async (req, res, next) => {
  try {
    // Ownership is derived strictly from authenticated req.userId; req.body is ignored
    const result = await replaceOwnAvatar(req.userId, req.validatedImage, deps);
    res.status(200).json({
      success: true,
      message: 'Profile picture updated successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAvatarHandler = (deps = {}) => async (req, res, next) => {
  try {
    // Ownership is derived strictly from authenticated req.userId; req.body is ignored
    const result = await removeOwnAvatar(req.userId, deps);
    res.status(200).json({
      success: true,
      message: 'Profile picture removed successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const uploadMyAvatar = uploadAvatarHandler();
export const removeMyAvatar = deleteAvatarHandler();

export const getPublicProfile = async (req, res, next) => {
  try {
    const username = normalizeUsernameParam(req.params.username);
    const profile = await getProfileByUsername(username, req.userId);
    res.status(200).json({
      success: true,
      data: {
        user: profile,
      },
    });
  } catch (error) {
    next(error);
  }
};
