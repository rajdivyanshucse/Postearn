import Post from '../models/Post.js';
import { deleteCloudinaryAsset, uploadPostImage } from './cloudinaryService.js';

export const serializeCreatedPost = (post, author) => ({
  _id: post._id.toString(),
  content: post.content,
  image: {
    url: post.image?.url || '',
  },
  author: {
    _id: author._id.toString(),
    name: author.name,
    username: author.username,
    profileImage: {
      url: author.profileImage?.url || '',
    },
  },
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
