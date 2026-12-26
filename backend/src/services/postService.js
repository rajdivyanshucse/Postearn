import Post from '../models/Post.js';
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

export const serializeFeedPost = (post) => ({
  _id: post._id.toString(),
  content: post.content || '',
  image: {
    url: post.image?.url || '',
  },
  author: serializeAuthor(post.author),
  createdAt: post.createdAt,
});

export const serializeCreatedPost = (post, author) => ({
  _id: post._id.toString(),
  content: post.content,
  image: {
    url: post.image?.url || '',
  },
  author: serializeAuthor(author),
  likes: [],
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

export const getFeedPosts = async ({ limit, cursor }) => {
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
    .select('_id content image.url author createdAt')
    .populate('author', 'name username profileImage.url')
    .lean();

  const hasMore = docs.length > limit;
  const pageDocs = hasMore ? docs.slice(0, limit) : docs;
  const lastDoc = hasMore ? pageDocs[pageDocs.length - 1] : null;
  const nextCursor = lastDoc ? encodeFeedCursor(lastDoc.createdAt, lastDoc._id) : null;

  return {
    posts: pageDocs.map(serializeFeedPost),
    pagination: {
      limit,
      hasMore,
      nextCursor,
    },
  };
};
