import mongoose from 'mongoose';
import User from '../models/User.js';
import AppError from '../utils/appError.js';

const isUnsupportedTransactionError = (error) => {
  if (!error) return false;
  if (error.code === 20 || error.codeName === 'IllegalOperation') return true;
  const msg = String(error.message || '');
  return (
    msg.includes('Transaction numbers are only allowed on a replica set member or mongos') ||
    msg.includes('does not support transactions')
  );
};

const serializeFollowListUser = (user) => ({
  _id: user._id.toString(),
  name: user.name,
  username: user.username,
  profileImage: {
    url: user.profileImage?.url || '',
  },
});

const arrayContainsId = (arr, targetId) => {
  if (!Array.isArray(arr) || !targetId) return false;
  const targetStr = targetId.toString();
  return arr.some((id) => id && id.toString() === targetStr);
};

const executeFollowWithTransaction = async ({ followerObjectId, targetObjectId, shouldFollow }) => {
  const session = await mongoose.startSession();
  let result = null;

  try {
    await session.withTransaction(async () => {
      const targetUpdate = shouldFollow
        ? { $addToSet: { followers: followerObjectId } }
        : { $pull: { followers: followerObjectId } };

      const followerUpdate = shouldFollow
        ? { $addToSet: { following: targetObjectId } }
        : { $pull: { following: targetObjectId } };

      const updatedTarget = await User.findOneAndUpdate(
        { _id: targetObjectId },
        targetUpdate,
        { returnDocument: 'after', projection: { _id: 1, followers: 1 }, session }
      ).lean();

      if (!updatedTarget) {
        throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
      }

      const updatedFollower = await User.findOneAndUpdate(
        { _id: followerObjectId },
        followerUpdate,
        { returnDocument: 'after', projection: { _id: 1, following: 1 }, session }
      ).lean();

      if (!updatedFollower) {
        throw new AppError('Authenticated user not found.', 404, 'USER_NOT_FOUND');
      }

      result = {
        targetUserId: updatedTarget._id.toString(),
        isFollowing: shouldFollow,
        followersCount: Array.isArray(updatedTarget.followers) ? updatedTarget.followers.length : 0,
        followingCount: Array.isArray(updatedFollower.following) ? updatedFollower.following.length : 0,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
};

const executeFollowWithCompensation = async ({ followerObjectId, targetObjectId, shouldFollow }) => {
  const targetUpdate = shouldFollow
    ? { $addToSet: { followers: followerObjectId } }
    : { $pull: { followers: followerObjectId } };

  const followerUpdate = shouldFollow
    ? { $addToSet: { following: targetObjectId } }
    : { $pull: { following: targetObjectId } };

  // Snapshot prior state using returnDocument: 'before' so compensation is strictly exact
  const targetBefore = await User.findOneAndUpdate(
    { _id: targetObjectId },
    targetUpdate,
    { returnDocument: 'before', projection: { _id: 1, followers: 1 } }
  ).lean();

  if (!targetBefore) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  const alreadyFollowingBefore = arrayContainsId(targetBefore.followers, followerObjectId);
  const didTargetChange = shouldFollow ? !alreadyFollowingBefore : alreadyFollowingBefore;
  const currentTargetCount = Array.isArray(targetBefore.followers) ? targetBefore.followers.length : 0;
  const nextTargetCount = didTargetChange
    ? Math.max(0, currentTargetCount + (shouldFollow ? 1 : -1))
    : currentTargetCount;

  let updatedFollower;
  try {
    updatedFollower = await User.findOneAndUpdate(
      { _id: followerObjectId },
      followerUpdate,
      { returnDocument: 'after', projection: { _id: 1, following: 1 } }
    ).lean();

    if (!updatedFollower) {
      throw new AppError('Authenticated user not found.', 404, 'USER_NOT_FOUND');
    }
  } catch (error) {
    // Roll back ONLY if step 1 actually mutated the target document
    if (didTargetChange) {
      const rollbackUpdate = shouldFollow
        ? { $pull: { followers: followerObjectId } }
        : { $addToSet: { followers: followerObjectId } };
      try {
        await User.findOneAndUpdate({ _id: targetObjectId }, rollbackUpdate).lean();
      } catch (rollbackError) {
        console.error(
          'Follow relationship rollback failed:',
          rollbackError?.message || 'Unknown error'
        );
      }
    }
    throw error;
  }

  return {
    targetUserId: targetBefore._id.toString(),
    isFollowing: shouldFollow,
    followersCount: nextTargetCount,
    followingCount: Array.isArray(updatedFollower.following) ? updatedFollower.following.length : 0,
  };
};

export const setFollowRelationship = async ({ followerId, targetUserId, shouldFollow }) => {
  const followerObjectId = new mongoose.Types.ObjectId(String(followerId));
  const targetObjectId = new mongoose.Types.ObjectId(String(targetUserId));

  if (followerObjectId.equals(targetObjectId)) {
    throw new AppError('You cannot follow or unfollow yourself.', 400, 'SELF_FOLLOW_NOT_ALLOWED');
  }

  try {
    // Primary path: full ACID transaction (MongoDB Atlas replica set)
    return await executeFollowWithTransaction({ followerObjectId, targetObjectId, shouldFollow });
  } catch (error) {
    if (isUnsupportedTransactionError(error)) {
      // Fallback strictly for standalone MongoDB deployments without replica set support
      return await executeFollowWithCompensation({ followerObjectId, targetObjectId, shouldFollow });
    }
    throw error;
  }
};

export const getFollowList = async ({ userId, field, page, limit }) => {
  const skip = (page - 1) * limit;

  // Bounded $slice avoids transferring an unbounded followers/following array
  const userDoc = await User.findById(userId)
    .select({ _id: 1, [field]: { $slice: [skip, limit + 1] } })
    .lean();

  if (!userDoc) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  const sliceIds = Array.isArray(userDoc[field]) ? userDoc[field] : [];
  const hasMore = sliceIds.length > limit;
  const pageIds = hasMore ? sliceIds.slice(0, limit) : sliceIds;

  if (pageIds.length === 0) {
    return {
      users: [],
      pagination: { page, limit, hasMore: false },
    };
  }

  // Single batched query projecting strictly safe public fields
  const relatedUsers = await User.find({ _id: { $in: pageIds } })
    .select('name username profileImage.url')
    .lean();

  const userMap = new Map(relatedUsers.map((u) => [u._id.toString(), u]));
  const orderedUsers = [];
  for (const id of pageIds) {
    const found = userMap.get(id.toString());
    if (found) {
      orderedUsers.push(serializeFollowListUser(found));
    }
  }

  return {
    users: orderedUsers,
    pagination: { page, limit, hasMore },
  };
};
