import mongoose from 'mongoose';
import Post from '../models/Post.js';
import User from '../models/User.js';
import AppError from '../utils/appError.js';
import { deleteCloudinaryAsset, uploadPostImage } from './cloudinaryService.js';
import {
  DEFAULT_FEED_SORT,
  DEFAULT_FEED_TYPE,
  encodeFeedCursor,
} from '../utils/postValidators.js';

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

const serializeReply = (reply) => ({
  _id: reply._id.toString(),
  text: reply.text,
  author: serializeAuthor(reply.author),
  createdAt: reply.createdAt,
  updatedAt: reply.updatedAt || reply.createdAt,
});

const serializeComment = (comment) => {
  const replies = Array.isArray(comment.replies) ? comment.replies : [];
  return {
    _id: comment._id.toString(),
    text: comment.text,
    author: serializeAuthor(comment.author),
    replyCount: replies.length,
    hasMoreReplies: replies.length > 0,
    createdAt: comment.createdAt,
  };
};

export const serializeFeedPost = (post, currentUserId) => {
  const likeMeta =
    typeof post.likeCount === 'number' && typeof post.isLiked === 'boolean'
      ? { likeCount: post.likeCount, isLiked: post.isLiked }
      : computeLikeMeta(post.likes, currentUserId);

  return {
    _id: post._id.toString(),
    content: post.content || '',
    image: {
      url: post.image?.url || '',
    },
    author: serializeAuthor(post.author),
    ...likeMeta,
    commentCount: Array.isArray(post.comments)
      ? post.comments.length
      : typeof post.commentCount === 'number'
        ? post.commentCount
        : 0,
    createdAt: post.createdAt,
  };
};

export const serializeCreatedPost = (post, author) => ({
  _id: post._id.toString(),
  content: post.content,
  image: {
    url: post.image?.url || '',
  },
  author: serializeAuthor(author),
  likeCount: 0,
  isLiked: false,
  commentCount: 0,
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

const buildTypeFilter = (type) => {
  if (type === 'text') {
    // Includes both text-only and text+image posts
    return { content: { $type: 'string', $ne: '' } };
  }
  if (type === 'image') {
    // Includes both image-only and text+image posts
    return { 'image.url': { $type: 'string', $ne: '' } };
  }
  return {};
};

const combineFilters = (...clauses) => {
  const active = clauses.filter((clause) => clause && Object.keys(clause).length > 0);
  if (active.length === 0) return {};
  if (active.length === 1) return active[0];
  return { $and: active };
};

export const getFeedPosts = async ({
  limit,
  cursor,
  sort = DEFAULT_FEED_SORT,
  type = DEFAULT_FEED_TYPE,
  currentUserId,
}) => {
  const typeFilter = buildTypeFilter(type);

  if (sort === 'popular') {
    const currentUserObjectId = currentUserId
      ? new mongoose.Types.ObjectId(String(currentUserId))
      : null;

    const pipeline = [];
    if (Object.keys(typeFilter).length > 0) {
      pipeline.push({ $match: typeFilter });
    }

    // Compute likeCount server-side without changing schema or loading full collection into Node
    pipeline.push({
      $addFields: {
        likeCount: { $size: { $ifNull: ['$likes', []] } },
      },
    });

    if (cursor) {
      pipeline.push({
        $match: {
          $or: [
            { likeCount: { $lt: cursor.likeCount } },
            { likeCount: cursor.likeCount, createdAt: { $lt: cursor.createdAt } },
            { likeCount: cursor.likeCount, createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
          ],
        },
      });
    }

    pipeline.push(
      { $sort: { likeCount: -1, createdAt: -1, _id: -1 } },
      { $limit: limit + 1 },
      {
        $project: {
          _id: 1,
          content: 1,
          'image.url': 1,
          author: 1,
          likeCount: 1,
          isLiked: currentUserObjectId
            ? { $in: [currentUserObjectId, { $ifNull: ['$likes', []] }] }
            : { $literal: false },
          commentCount: { $size: { $ifNull: ['$comments', []] } },
          createdAt: 1,
        },
      }
    );

    const docs = await Post.aggregate(pipeline);
    const hasMore = docs.length > limit;
    const pageDocs = hasMore ? docs.slice(0, limit) : docs;

    if (pageDocs.length > 0) {
      await Post.populate(pageDocs, {
        path: 'author',
        select: 'name username profileImage.url',
      });
    }

    const lastDoc = hasMore ? pageDocs[pageDocs.length - 1] : null;
    const nextCursor = lastDoc
      ? encodeFeedCursor(lastDoc.createdAt, lastDoc._id, {
          sort: 'popular',
          likeCount: typeof lastDoc.likeCount === 'number' ? lastDoc.likeCount : 0,
        })
      : null;

    return {
      posts: pageDocs.map((doc) => serializeFeedPost(doc, currentUserId)),
      pagination: {
        limit,
        hasMore,
        nextCursor,
      },
      filters: {
        sort,
        type,
      },
    };
  }

  // Chronological keyset pagination (newest: desc, oldest: asc)
  const isOldest = sort === 'oldest';
  const dateOp = isOldest ? '$gt' : '$lt';
  const idOp = isOldest ? '$gt' : '$lt';
  const sortSpec = isOldest ? { createdAt: 1, _id: 1 } : { createdAt: -1, _id: -1 };

  const cursorFilter = cursor
    ? {
        $or: [
          { createdAt: { [dateOp]: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { [idOp]: cursor.id } },
        ],
      }
    : {};

  const filter = combineFilters(typeFilter, cursorFilter);

  // Fetch limit + 1 to detect hasMore without an extra countDocuments() query
  // Project comments._id only so full embedded comment text/authors stay off the feed payload
  const docs = await Post.find(filter)
    .sort(sortSpec)
    .limit(limit + 1)
    .select('_id content image.url author likes comments._id createdAt')
    .populate('author', 'name username profileImage.url')
    .lean();

  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;
  const lastDoc = hasMore ? pageDocs[pageDocs.length - 1] : null;
  const nextCursor = lastDoc
    ? encodeFeedCursor(lastDoc.createdAt, lastDoc._id, { sort })
    : null;

  return {
    posts: pageDocs.map((doc) => serializeFeedPost(doc, currentUserId)),
    pagination: {
      limit,
      hasMore,
      nextCursor,
    },
    filters: {
      sort,
      type,
    },
  };
};

export const getUserPosts = async ({ authorId, limit, cursor, currentUserId }) => {
  const userExists = await User.exists({ _id: authorId });
  if (!userExists) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  const authorFilter = { author: new mongoose.Types.ObjectId(String(authorId)) };
  const cursorFilter = cursor
    ? {
        $or: [
          { createdAt: { $lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
        ],
      }
    : {};

  const filter = combineFilters(authorFilter, cursorFilter);

  const docs = await Post.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .select('_id content image.url author likes comments._id createdAt')
    .populate('author', 'name username profileImage.url')
    .lean();

  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;
  const lastDoc = hasMore ? pageDocs[pageDocs.length - 1] : null;
  const nextCursor = lastDoc
    ? encodeFeedCursor(lastDoc.createdAt, lastDoc._id, { sort: 'newest' })
    : null;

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

export const getPostComments = async ({ postId, page, limit }) => {
  const skip = (page - 1) * limit;

  // Bounded slice (limit + 1) avoids transferring an unbounded embedded comments array
  const post = await Post.findById(postId)
    .select({ _id: 1, comments: { $slice: [skip, limit + 1] } })
    .populate('comments.author', 'name username profileImage.url')
    .lean();

  if (!post) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  const slice = Array.isArray(post.comments) ? post.comments : [];
  const hasMore = slice.length > limit;
  const pageComments = hasMore ? slice.slice(0, limit) : slice;

  return {
    comments: pageComments.map(serializeComment),
    pagination: {
      page,
      limit,
      hasMore,
    },
  };
};

export const addPostComment = async ({ postId, authorId, author, text }) => {
  const commentId = new mongoose.Types.ObjectId();
  const now = new Date();
  const userObjectId = new mongoose.Types.ObjectId(String(authorId));

  const newComment = {
    _id: commentId,
    author: userObjectId,
    text,
    createdAt: now,
    updatedAt: now,
  };

  // Atomic $push avoids read-modify-save races
  const updatedPost = await Post.findOneAndUpdate(
    { _id: postId },
    { $push: { comments: newComment } },
    {
      returnDocument: 'after',
      projection: { _id: 1, 'comments._id': 1 },
    }
  ).lean();

  if (!updatedPost) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  return {
    comment: {
      _id: commentId.toString(),
      text,
      author: serializeAuthor(author),
      replyCount: 0,
      hasMoreReplies: false,
      createdAt: now,
    },
    commentCount: Array.isArray(updatedPost.comments) ? updatedPost.comments.length : 1,
  };
};

export const getCommentReplies = async ({ postId, commentId, page, limit }) => {
  const skip = (page - 1) * limit;
  const postObjectId = new mongoose.Types.ObjectId(String(postId));
  const commentObjectId = new mongoose.Types.ObjectId(String(commentId));

  // Database-side pagination with deterministic (createdAt, _id) ordering and $ifNull compatibility
  const results = await Post.aggregate([
    { $match: { _id: postObjectId } },
    {
      $project: {
        matchedComment: {
          $first: {
            $filter: {
              input: { $ifNull: ['$comments', []] },
              as: 'c',
              cond: { $eq: ['$$c._id', commentObjectId] },
            },
          },
        },
      },
    },
    {
      $project: {
        commentExists: { $cond: [{ $ifNull: ['$matchedComment._id', false] }, true, false] },
        repliesRaw: { $ifNull: ['$matchedComment.replies', []] },
      },
    },
    {
      $project: {
        commentExists: 1,
        replyCount: { $size: '$repliesRaw' },
        sortedReplies: {
          $sortArray: {
            input: '$repliesRaw',
            sortBy: { createdAt: 1, _id: 1 },
          },
        },
      },
    },
    {
      $project: {
        commentExists: 1,
        replyCount: 1,
        replies: { $slice: ['$sortedReplies', skip, limit + 1] },
      },
    },
  ]);

  if (!Array.isArray(results) || results.length === 0) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  const row = results[0];
  if (!row.commentExists) {
    throw new AppError('Comment not found.', 404, 'COMMENT_NOT_FOUND');
  }

  const slice = Array.isArray(row.replies) ? row.replies : [];
  const hasMore = slice.length > limit;
  const pageReplies = hasMore ? slice.slice(0, limit) : slice;

  if (pageReplies.length > 0) {
    await User.populate(pageReplies, {
      path: 'author',
      select: 'name username profileImage.url',
    });
  }

  return {
    postId: postObjectId.toString(),
    commentId: commentObjectId.toString(),
    replies: pageReplies.map(serializeReply),
    replyCount: typeof row.replyCount === 'number' ? row.replyCount : pageReplies.length,
    pagination: {
      page,
      limit,
      hasMore,
    },
  };
};

export const addCommentReply = async ({ postId, commentId, authorId, author, text }) => {
  const replyId = new mongoose.Types.ObjectId();
  const now = new Date();
  const userObjectId = new mongoose.Types.ObjectId(String(authorId));
  const commentObjectId = new mongoose.Types.ObjectId(String(commentId));

  const newReply = {
    _id: replyId,
    author: userObjectId,
    text,
    createdAt: now,
    updatedAt: now,
  };

  // Atomic positional $push prevents read-modify-save races
  const updatedPost = await Post.findOneAndUpdate(
    { _id: postId, 'comments._id': commentObjectId },
    { $push: { 'comments.$.replies': newReply } },
    {
      returnDocument: 'after',
      projection: { _id: 1, comments: { $elemMatch: { _id: commentObjectId } } },
    }
  ).lean();

  if (!updatedPost) {
    const existingPost = await Post.findById(postId).select('_id').lean();
    if (!existingPost) {
      throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
    }
    throw new AppError('Comment not found.', 404, 'COMMENT_NOT_FOUND');
  }

  const parentComment = Array.isArray(updatedPost.comments) ? updatedPost.comments[0] : null;
  const replyCount = Array.isArray(parentComment?.replies) ? parentComment.replies.length : 1;

  return {
    postId: updatedPost._id.toString(),
    commentId: commentObjectId.toString(),
    reply: {
      _id: replyId.toString(),
      text,
      author: serializeAuthor(author),
      createdAt: now,
      updatedAt: now,
    },
    replyCount,
  };
};

export const deleteCommentReply = async ({ postId, commentId, replyId, userId }) => {
  const userObjectId = new mongoose.Types.ObjectId(String(userId));
  const commentObjectId = new mongoose.Types.ObjectId(String(commentId));
  const replyObjectId = new mongoose.Types.ObjectId(String(replyId));

  // Atomic conditional pull: succeeds ONLY if post, comment, and reply exist AND reply belongs to userId
  const updatedPost = await Post.findOneAndUpdate(
    {
      _id: postId,
      comments: {
        $elemMatch: {
          _id: commentObjectId,
          replies: { $elemMatch: { _id: replyObjectId, author: userObjectId } },
        },
      },
    },
    {
      $pull: {
        'comments.$.replies': { _id: replyObjectId, author: userObjectId },
      },
    },
    {
      returnDocument: 'after',
      projection: { _id: 1, comments: { $elemMatch: { _id: commentObjectId } } },
    }
  ).lean();

  if (updatedPost) {
    const parentComment = Array.isArray(updatedPost.comments) ? updatedPost.comments[0] : null;
    return {
      postId: updatedPost._id.toString(),
      commentId: commentObjectId.toString(),
      replyId: replyObjectId.toString(),
      replyCount: Array.isArray(parentComment?.replies) ? parentComment.replies.length : 0,
    };
  }

  // Distinguish 404 POST_NOT_FOUND vs COMMENT_NOT_FOUND vs REPLY_NOT_FOUND vs 403 FORBIDDEN
  const existingPost = await Post.findById(postId)
    .select('_id comments._id comments.replies._id comments.replies.author')
    .lean();

  if (!existingPost) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  const targetComment = Array.isArray(existingPost.comments)
    ? existingPost.comments.find((c) => c._id.toString() === commentObjectId.toString())
    : null;

  if (!targetComment) {
    throw new AppError('Comment not found.', 404, 'COMMENT_NOT_FOUND');
  }

  const replies = Array.isArray(targetComment.replies) ? targetComment.replies : [];
  const targetReply = replies.find((r) => r._id.toString() === replyObjectId.toString());

  if (!targetReply) {
    throw new AppError('Reply not found.', 404, 'REPLY_NOT_FOUND');
  }

  throw new AppError('You are not authorized to delete this reply.', 403, 'FORBIDDEN');
};

export const deletePostComment = async ({ postId, commentId, userId }) => {
  const userObjectId = new mongoose.Types.ObjectId(String(userId));

  // Atomic conditional pull: succeeds ONLY if post exists, comment exists, and belongs to userId
  const updatedPost = await Post.findOneAndUpdate(
    {
      _id: postId,
      comments: { $elemMatch: { _id: commentId, author: userObjectId } },
    },
    {
      $pull: { comments: { _id: commentId, author: userObjectId } },
    },
    {
      returnDocument: 'after',
      projection: { _id: 1, 'comments._id': 1 },
    }
  ).lean();

  if (updatedPost) {
    return {
      postId: updatedPost._id.toString(),
      commentId: commentId.toString(),
      commentCount: Array.isArray(updatedPost.comments) ? updatedPost.comments.length : 0,
    };
  }

  // Distinguish 404 POST_NOT_FOUND vs 404 COMMENT_NOT_FOUND vs 403 FORBIDDEN accurately
  const existingPost = await Post.findById(postId)
    .select('_id comments._id comments.author')
    .lean();

  if (!existingPost) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  const targetComment = Array.isArray(existingPost.comments)
    ? existingPost.comments.find((c) => c._id.toString() === commentId.toString())
    : null;

  if (!targetComment) {
    throw new AppError('Comment not found.', 404, 'COMMENT_NOT_FOUND');
  }

  throw new AppError('You are not authorized to delete this comment.', 403, 'FORBIDDEN');
};

export const getPostById = async ({ postId, currentUserId }) => {
  const post = await Post.findById(postId)
    .select('_id content image.url author likes comments._id createdAt')
    .populate('author', 'name username profileImage.url')
    .lean();

  if (!post) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  return serializeFeedPost(post, currentUserId);
};

export const updatePostContent = async ({ postId, userId, content }) => {
  const userObjectId = new mongoose.Types.ObjectId(String(userId));

  const existing = await Post.findById(postId)
    .select('_id author image.url')
    .lean();

  if (!existing) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  if (!existing.author || existing.author.toString() !== userObjectId.toString()) {
    throw new AppError('You are not authorized to edit this post.', 403, 'FORBIDDEN');
  }

  const hasExistingImage = typeof existing.image?.url === 'string' && existing.image.url.trim().length > 0;
  if (content.length === 0 && !hasExistingImage) {
    throw new AppError('A post must contain text, an image, or both.', 400, 'VALIDATION_ERROR', [
      { field: 'content', message: 'A post must contain text, an image, or both.' },
    ]);
  }

  // Atomic owner-scoped update preserves image, author, likes, comments, and createdAt
  const updated = await Post.findOneAndUpdate(
    { _id: postId, author: userObjectId },
    { $set: { content } },
    {
      returnDocument: 'after',
      projection: '_id content image.url author likes comments._id createdAt',
    }
  )
    .populate('author', 'name username profileImage.url')
    .lean();

  if (!updated) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  return serializeFeedPost(updated, userId);
};

export const deletePostRecord = async (
  { postId, userId },
  { deleteImage = deleteCloudinaryAsset } = {}
) => {
  const userObjectId = new mongoose.Types.ObjectId(String(userId));

  const existing = await Post.findById(postId)
    .select('_id author image.publicId')
    .lean();

  if (!existing) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  if (!existing.author || existing.author.toString() !== userObjectId.toString()) {
    throw new AppError('You are not authorized to delete this post.', 403, 'FORBIDDEN');
  }

  // DB-first atomic owner-scoped delete: never delete Cloudinary asset if DB delete fails
  const deleted = await Post.findOneAndDelete({
    _id: postId,
    author: userObjectId,
  })
    .select('_id image.publicId')
    .lean();

  if (!deleted) {
    throw new AppError('Post not found.', 404, 'POST_NOT_FOUND');
  }

  let mediaCleanupPending = false;
  const publicId = deleted.image?.publicId || '';
  if (publicId) {
    try {
      const cleanupResult = await deleteImage(publicId);
      if (cleanupResult && cleanupResult.ok === false) {
        mediaCleanupPending = true;
      }
    } catch (cleanupError) {
      // Log sanitized message only — authoritative DB record is already deleted
      console.error(
        'Post deleted from DB but Cloudinary cleanup failed:',
        cleanupError?.message || 'Unknown error'
      );
      mediaCleanupPending = true;
    }
  }

  return mediaCleanupPending
    ? { postId: deleted._id.toString(), mediaCleanupPending: true }
    : { postId: deleted._id.toString() };
};
