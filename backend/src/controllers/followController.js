import { getFollowList, setFollowRelationship } from '../services/followService.js';
import {
  rejectFollowRequestBody,
  validateFollowListQuery,
  validateUserIdParam,
} from '../utils/followValidators.js';

export const followUser = async (req, res, next) => {
  try {
    rejectFollowRequestBody(req.body);
    const targetUserId = validateUserIdParam(req.params.userId);
    // Follower identity comes exclusively from authenticated req.userId
    const result = await setFollowRelationship({
      followerId: req.userId,
      targetUserId,
      shouldFollow: true,
    });

    res.status(200).json({
      success: true,
      message: 'User followed successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const unfollowUser = async (req, res, next) => {
  try {
    rejectFollowRequestBody(req.body);
    const targetUserId = validateUserIdParam(req.params.userId);
    // Follower identity comes exclusively from authenticated req.userId
    const result = await setFollowRelationship({
      followerId: req.userId,
      targetUserId,
      shouldFollow: false,
    });

    res.status(200).json({
      success: true,
      message: 'User unfollowed successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const listFollowers = async (req, res, next) => {
  try {
    const userId = validateUserIdParam(req.params.userId);
    const { page, limit } = validateFollowListQuery(req.query);
    const result = await getFollowList({
      userId,
      field: 'followers',
      page,
      limit,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const listFollowing = async (req, res, next) => {
  try {
    const userId = validateUserIdParam(req.params.userId);
    const { page, limit } = validateFollowListQuery(req.query);
    const result = await getFollowList({
      userId,
      field: 'following',
      page,
      limit,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
