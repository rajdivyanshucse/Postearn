import { createPostRecord } from '../services/postService.js';
import { validateCreatePostInput } from '../utils/postValidators.js';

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

export const createPost = createPostHandler();
