import mongoose from 'mongoose';
import User from '../models/User.js';
import Post from '../models/Post.js';
import { serializeFeedPost } from './postService.js';

const serializeSearchUser = (user, currentUserId) => {
  const followers = Array.isArray(user.followers) ? user.followers : [];
  const following = Array.isArray(user.following) ? user.following : [];
  const currentIdStr = currentUserId ? String(currentUserId) : '';

  return {
    _id: user._id.toString(),
    name: user.name,
    username: user.username,
    profileImage: {
      url: user.profileImage?.url || '',
    },
    followersCount: followers.length,
    followingCount: following.length,
    isFollowing: currentIdStr
      ? followers.some((id) => id && id.toString() === currentIdStr)
      : false,
  };
};

export const searchUsers = async ({ q, escapedQ, page, limit, currentUserId }) => {
  const currentUserObjectId = new mongoose.Types.ObjectId(String(currentUserId));
  const regex = new RegExp(escapedQ, 'i');
  const skip = (page - 1) * limit;

  // Database-side filtering, excluding the currently authenticated user
  const filter = {
    _id: { $ne: currentUserObjectId },
    $or: [{ username: regex }, { name: regex }],
  };

  const docs = await User.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit + 1)
    .select('_id name username profileImage.url followers following')
    .lean();

  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;

  return {
    query: q,
    users: pageDocs.map((doc) => serializeSearchUser(doc, currentUserId)),
    pagination: {
      page,
      limit,
      hasMore,
    },
  };
};

export const searchPosts = async ({ q, escapedQ, page, limit, currentUserId }) => {
  const regex = new RegExp(escapedQ, 'i');
  const skip = (page - 1) * limit;

  // Ensures image-only posts (content: '') never match text searches
  const filter = {
    content: { $type: 'string', $ne: '', $regex: regex },
  };

  const docs = await Post.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit + 1)
    .select('_id content image.url author likes comments._id createdAt')
    .populate('author', 'name username profileImage.url')
    .lean();

  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;

  return {
    query: q,
    posts: pageDocs.map((doc) => serializeFeedPost(doc, currentUserId)),
    pagination: {
      page,
      limit,
      hasMore,
    },
  };
};
