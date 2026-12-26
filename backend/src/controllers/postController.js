import { createTextPost } from '../services/postService.js';
import { validateCreatePostInput } from '../utils/postValidators.js';

export const createPost = async (req, res, next) => {
  try {
    const { content } = validateCreatePostInput(req.body);

    // Author identity is derived exclusively from authenticated req.userId
    const post = await createTextPost({
      authorId: req.userId,
      author: req.user,
      content,
    });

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
