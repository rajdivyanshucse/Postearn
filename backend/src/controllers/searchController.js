import { searchPosts, searchUsers } from '../services/searchService.js';
import { validateSearchQuery } from '../utils/searchValidators.js';

export const findUsers = async (req, res, next) => {
  try {
    const { q, escapedQ, page, limit } = validateSearchQuery(req.query);
    const result = await searchUsers({
      q,
      escapedQ,
      page,
      limit,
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

export const findPosts = async (req, res, next) => {
  try {
    const { q, escapedQ, page, limit } = validateSearchQuery(req.query);
    const result = await searchPosts({
      q,
      escapedQ,
      page,
      limit,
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
