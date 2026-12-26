import Post from '../models/Post.js';

export const serializeCreatedPost = (post, author) => ({
  _id: post._id.toString(),
  content: post.content,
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

export const createTextPost = async ({ authorId, author, content }) => {
  const createdPost = await Post.create({
    author: authorId,
    content,
  });

  return serializeCreatedPost(createdPost, author);
};
