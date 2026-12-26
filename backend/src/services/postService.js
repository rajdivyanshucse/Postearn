import mongoose from 'mongoose';
import Post from '../models/Post.js';
import AppError from '../utils/appError.js';
import { deleteCloudinaryAsset, uploadPostImage } from './cloudinaryService.js';
import { encodeFeedCursor } from '../utils/postValidators.js';

const serializeAuthor = (author) => {
  if (!author || !author._id) {
    return {
      _id: null,
      name: 'Deleted User',
      username: 'deleted',
      profileImage: { url: '' },
    };
  }

  return {
    _id: author._id.toString(),
    name: author.name,
    username: author.username,
    profileImage: {
      url: author.profileImage?.url || '',
    },
  };
};

const computeLikeMeta = (likes, currentUserId) => {
  const likesArray = Array.isArray(likes) ? likes : [];
  const currentIdStr = currentUserId ? String(currentUserId) : '';
  const isLiked = currentIdStr
    ? likesArray.some((id) => id && id.toString() === currentIdStr)
    : false;

  return {
    likeCount: likesArray.length,
    isLiked,
  };
};

export const serializeFeedPost = (post, currentUserId) => ({
  _id: post._id.toString(),
  content: post.content || '',
  image: {
    url: post.image?.url || '',
  },
  author: serializeAuthor(post.author),
  ...computeLikeMeta(post.likes, currentUserId),
  createdAt: post.createdAt,
});

export const serializeCreatedPost = (post, author) => ({
  _id: post._id.toString(),
  content: post.content,
  image: {
    url: post.image?.url || '',
  },
  author: serializeAuthor(author),
  likeCount: 0,
  isLiked: false,
  comments: [],
  createdAt: post.createdAt,
});

export const createPostRecord = async (
  { authorId, author, content, image },
  { uploadImage = uploadPostImage, deleteImage = deleteCloudinaryAsset } = {}
) => {
  let uploadedImage = { url: '', publicId: '' };

  if (image?.buffer) {
    // If Cloudinary fails, error propagates and no Post document is created
    uploadedImage = await uploadImage(image.buffer, image);
  }

  let createdPost;
  try {
    createdPost = await Post.create({
      author: authorId,
      content,
      image: uploadedImage,
    });
  } catch (dbError) {
    // Best-effort cleanup of uploaded Cloudinary asset to prevent orphaned files
    if (uploadedImage.publicId) {
      try {
        await deleteImage(uploadedImage.publicId);
      } catch (cleanupError) {
        console.error(
          'Post save failed and Cloudinary cleanup also failed:',
          cleanupError?.message || 'Unknown error'
        );
      }
    }
    throw dbError;
  }

  return serializeCreatedPost(createdPost, author);
};

// Backwards-compatible alias for Phase 8 callers
export const createTextPost = (params, deps) => createPostRecord(params, deps);

export const getFeedPosts = async ({ limit, cursor, currentUserId }) => {
  const filter = cursor
    ? {
        $or: [
          { createdAt: { $lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
        ],
      }
    : {};

  // Fetch limit + 1 to detect hasMore without an extra countDocuments() query
  const docs = await Post.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .select('_id content image.url author likes createdAt')
    .populate('author', 'name username profileImage.url')
    .lean();

  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;
  const lastDoc = hasMore ? pageDocs[pageDocs.length - 1] : null;
  const nextCursor = lastDoc ? encodeFeedCursor(lastDoc.createdAt, lastDoc._id) : null;

  return {
    posts: pageDocs.map((doc) => serializeFeedPost(doc, currentUserId)),
    pagination: {
      limit,
      hasMore,
      nextCursor,
    },
  };
};

export const setPostLikeState = async ({ postId, userId, shouldLike }) => {
  const userObjectId = new mongoose.Types.ObjectId(String(userId));
  const update = shouldLike
    ? { $addToSet: { likes: userObjectId } }
    : { $pull: { likes: userObjectId } };

  // Atomic update prevents duplicate likes and lost updates under concurrency
  const updatedPost = await Post.findOneAndUpdate(
    { _id: postId },
    update,
    {
      returnDocument: 'after',
      projection: { _id: 1, likes: 1 },
    }
  ).lean();

  if (!updatedPost) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  const { likeCount, isLiked } = computeLikeMeta(updatedPost.likes, userObjectId);

  return {
    postId: updatedPost._id.toString(),
    isLiked,
    likeCount,
  };
};
