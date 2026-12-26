import { createPostRecord, getFeedPosts, setPostLikeState } from '../services/postService.js';
import {
  validateCreatePostInput,
  validateFeedQuery,
  validatePostIdParam,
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
    const { limit, cursor } = validateFeedQuery(req.query);
    const result = await getFeedPosts({ limit, cursor, currentUserId: req.userId });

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

export const createPost = createPostHandler();
