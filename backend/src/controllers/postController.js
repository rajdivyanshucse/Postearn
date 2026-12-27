import {
  addCommentReply,
  addPostComment,
  createPostRecord,
  deleteCommentReply,
  deletePostComment,
  deletePostRecord,
  getCommentReplies,
  getFeedPosts,
  getPostById,
  getPostComments,
  getUserPosts,
  setPostLikeState,
  updatePostContent,
} from '../services/postService.js';
import { validateUserIdParam } from '../utils/followValidators.js';
import {
  validateCommentIdParam,
  validateCommentsQuery,
  validateCreateCommentInput,
  validateCreatePostInput,
  validateCreateReplyInput,
  validateEditPostInput,
  validateFeedQuery,
  validatePostIdParam,
  validateRepliesQuery,
  validateReplyIdParam,
} from '../utils/postValidators.js';

export const createPostHandler = (deps = {}) => async (req, res, next) => {
  try {
    const validatedImage = req.validatedImage || null;
    const { content } = validateCreatePostInput(req.body, {
      hasImage: Boolean(validatedImage),
    });

    // Author identity is derived exclusively from authenticated req.userId
    const post = await createPostRecord(
      {
        authorId: req.userId,
        author: req.user,
        content,
        image: validatedImage,
      },
      deps
    );

    res.status(201).json({
      success: true,
      message: 'Post created successfully.',
      data: {
        post,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const listPosts = async (req, res, next) => {
  try {
    const { limit, sort, type, cursor } = validateFeedQuery(req.query);
    const result = await getFeedPosts({
      limit,
      sort,
      type,
      cursor,
      currentUserId: req.userId,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const listUserPosts = async (req, res, next) => {
  try {
    const authorId = validateUserIdParam(req.params.userId);
    const { limit, cursor } = validateFeedQuery(req.query);
    const result = await getUserPosts({
      authorId,
      limit,
      cursor,
      currentUserId: req.userId,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const likePost = async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    // Acting user comes exclusively from authenticated req.userId (never req.body)
    const result = await setPostLikeState({
      postId,
      userId: req.userId,
      shouldLike: true,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const unlikePost = async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    // Acting user comes exclusively from authenticated req.userId (never req.body)
    const result = await setPostLikeState({
      postId,
      userId: req.userId,
      shouldLike: false,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const listComments = async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    const { page, limit } = validateCommentsQuery(req.query);
    const result = await getPostComments({ postId, page, limit });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const addComment = async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    const { text } = validateCreateCommentInput(req.body);
    // Author identity derived exclusively from authenticated req.userId
    const result = await addPostComment({
      postId,
      authorId: req.userId,
      author: req.user,
      text,
    });

    res.status(201).json({
      success: true,
      message: 'Comment added successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const removeComment = async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    const commentId = validateCommentIdParam(req.params.commentId);
    // Acting user derived exclusively from authenticated req.userId
    const result = await deletePostComment({
      postId,
      commentId,
      userId: req.userId,
    });

    res.status(200).json({
      success: true,
      message: 'Comment deleted successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const listReplies = async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    const commentId = validateCommentIdParam(req.params.commentId);
    const { page, limit } = validateRepliesQuery(req.query);
    const result = await getCommentReplies({ postId, commentId, page, limit });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const addReply = async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    const commentId = validateCommentIdParam(req.params.commentId);
    const { text } = validateCreateReplyInput(req.body);
    // Reply author identity derived exclusively from authenticated req.userId
    const result = await addCommentReply({
      postId,
      commentId,
      authorId: req.userId,
      author: req.user,
      text,
    });

    res.status(201).json({
      success: true,
      message: 'Reply added successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const removeReply = async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    const commentId = validateCommentIdParam(req.params.commentId);
    const replyId = validateReplyIdParam(req.params.replyId);
    // Acting user derived exclusively from authenticated req.userId
    const result = await deleteCommentReply({
      postId,
      commentId,
      replyId,
      userId: req.userId,
    });

    res.status(200).json({
      success: true,
      message: 'Reply deleted successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getSinglePost = async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    const post = await getPostById({ postId, currentUserId: req.userId });

    res.status(200).json({
      success: true,
      data: { post },
    });
  } catch (error) {
    next(error);
  }
};

export const editPost = async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    const { content } = validateEditPostInput(req.body);
    // Ownership enforced strictly against authenticated req.userId
    const post = await updatePostContent({
      postId,
      userId: req.userId,
      content,
    });

    res.status(200).json({
      success: true,
      message: 'Post updated successfully.',
      data: { post },
    });
  } catch (error) {
    next(error);
  }
};

export const deletePostHandler = (deps = {}) => async (req, res, next) => {
  try {
    const postId = validatePostIdParam(req.params.postId);
    // Ownership enforced strictly against authenticated req.userId
    const result = await deletePostRecord(
      {
        postId,
        userId: req.userId,
      },
      deps
    );

    res.status(200).json({
      success: true,
      message: 'Post deleted successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const deletePost = deletePostHandler();

export const createPost = createPostHandler();
