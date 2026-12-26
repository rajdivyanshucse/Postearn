import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Post from '../src/models/Post.js';
import { connectDB, getDatabaseStatus } from '../src/config/db.js';

const validUserData = () => ({
  name: 'Aarav Sharma',
  username: '  Aarav_Dev  ',
  email: '  AARAV@Example.COM  ',
  password: 'PlainPlaceholderPassword123',
  bio: 'Full stack developer',
  profileImage: {
    url: 'https://res.cloudinary.com/demo/image/upload/v1/avatar.jpg',
    publicId: 'postearn/avatars/aarav',
  },
});

describe('Collection & Model Constraints', () => {
  it('registers strictly two Mongoose models: User and Post', () => {
    const modelNames = Object.keys(mongoose.models).sort();
    assert.deepEqual(modelNames, ['Post', 'User']);
  });

  it('maps models to explicit collection names users and posts', () => {
    assert.equal(User.collection.name, 'users');
    assert.equal(Post.collection.name, 'posts');
  });

  it('configures timestamps on both models', () => {
    assert.equal(User.schema.options.timestamps, true);
    assert.equal(Post.schema.options.timestamps, true);
  });
});

describe('User Model Validation & Schema', () => {
  it('accepts a valid User document and normalizes username & email', async () => {
    const user = new User(validUserData());
    await user.validate();

    assert.equal(user.username, 'aarav_dev');
    assert.equal(user.email, 'aarav@example.com');
    assert.equal(user.followers.length, 0);
    assert.equal(user.following.length, 0);
  });

  it('rejects missing required User fields', async () => {
    const user = new User({});
    await assert.rejects(
      () => user.validate(),
      (err) => {
        assert.equal(err.name, 'ValidationError');
        assert.ok(err.errors.name);
        assert.ok(err.errors.username);
        assert.ok(err.errors.email);
        assert.ok(err.errors.password);
        return true;
      }
    );
  });

  it('rejects invalid email format', async () => {
    const user = new User({ ...validUserData(), email: 'not-an-email' });
    await assert.rejects(
      () => user.validate(),
      (err) => Boolean(err.errors?.email)
    );
  });

  it('rejects invalid or reserved usernames', async () => {
    const badChars = new User({ ...validUserData(), username: 'bad-name!' });
    await assert.rejects(() => badChars.validate(), (err) => Boolean(err.errors?.username));

    const reserved = new User({ ...validUserData(), username: 'settings' });
    await assert.rejects(() => reserved.validate(), (err) => Boolean(err.errors?.username));
  });

  it('excludes password from default query selection and JSON serialization', () => {
    assert.equal(User.schema.path('password').options.select, false);

    const user = new User(validUserData());
    const json = user.toJSON();
    assert.equal('password' in json, false);
  });

  it('rejects self-references in followers and following', async () => {
    const user = new User(validUserData());
    user.followers = [user._id];
    await assert.rejects(
      () => user.validate(),
      (err) => Boolean(err.errors?.followers)
    );

    const user2 = new User(validUserData());
    user2.following = [user2._id];
    await assert.rejects(
      () => user2.validate(),
      (err) => Boolean(err.errors?.following)
    );
  });

  it('rejects non-HTTPS profileImage URL', async () => {
    const user = new User({
      ...validUserData(),
      profileImage: { url: 'http://insecure.example.com/avatar.jpg', publicId: '' },
    });
    await assert.rejects(
      () => user.validate(),
      (err) => Boolean(err.errors?.['profileImage.url'])
    );
  });

  it('configures unique email/username indexes and createdAt discovery index', () => {
    assert.equal(User.schema.path('email').options.unique, true);
    assert.equal(User.schema.path('username').options.unique, true);

    const indexes = User.schema.indexes();
    assert.ok(indexes.some(([keys]) => keys.createdAt === -1));
    assert.equal(User.schema.path('followers').options.type[0].ref, 'User');
    assert.equal(User.schema.path('following').options.type[0].ref, 'User');
  });
});

describe('Post Model Validation, Embedded Comments & Indexes', () => {
  const authorId = new mongoose.Types.ObjectId();
  const commenterId = new mongoose.Types.ObjectId();

  it('accepts a valid text-only post', async () => {
    const post = new Post({ author: authorId, content: 'Hello Postearn!' });
    await post.validate();
    assert.equal(post.content, 'Hello Postearn!');
    assert.equal(post.image.url, '');
  });

  it('accepts a valid image-only post', async () => {
    const post = new Post({
      author: authorId,
      content: '   ',
      image: {
        url: 'https://res.cloudinary.com/demo/image/upload/v1/post.jpg',
        publicId: 'postearn/posts/sample',
      },
    });
    await post.validate();
    assert.equal(post.content, '');
    assert.equal(post.image.url, 'https://res.cloudinary.com/demo/image/upload/v1/post.jpg');
  });

  it('accepts a valid text-and-image post', async () => {
    const post = new Post({
      author: authorId,
      content: 'Photo update!',
      image: {
        url: 'https://res.cloudinary.com/demo/image/upload/v1/post.png',
        publicId: 'postearn/posts/sample2',
      },
    });
    await post.validate();
  });

  it('rejects an empty post (blank text and no image)', async () => {
    const post = new Post({ author: authorId, content: '   ' });
    await assert.rejects(
      () => post.validate(),
      (err) => Boolean(err.errors?.content)
    );
  });

  it('rejects post content exceeding 1000 characters', async () => {
    const post = new Post({ author: authorId, content: 'a'.repeat(1001) });
    await assert.rejects(
      () => post.validate(),
      (err) => Boolean(err.errors?.content)
    );
  });

  it('embeds valid comments with _id, author ref, text, and timestamps', async () => {
    const post = new Post({
      author: authorId,
      content: 'Nice day!',
      comments: [{ author: commenterId, text: 'Great post!' }],
    });
    await post.validate();

    assert.equal(post.comments.length, 1);
    assert.ok(post.comments[0]._id instanceof mongoose.Types.ObjectId);
    assert.equal(post.comments[0].author.toString(), commenterId.toString());
    assert.equal(post.comments[0].text, 'Great post!');
    assert.equal(Post.schema.path('comments').schema.options.timestamps, true);
  });

  it('rejects invalid embedded comment data (missing author, empty text, too long)', async () => {
    const missingAuthor = new Post({
      author: authorId,
      content: 'Valid post',
      comments: [{ text: 'Missing author' }],
    });
    await assert.rejects(
      () => missingAuthor.validate(),
      (err) => Boolean(err.errors?.['comments.0.author'])
    );

    const emptyText = new Post({
      author: authorId,
      content: 'Valid post',
      comments: [{ author: commenterId, text: '   ' }],
    });
    await assert.rejects(
      () => emptyText.validate(),
      (err) => Boolean(err.errors?.['comments.0.text'])
    );

    const tooLong = new Post({
      author: authorId,
      content: 'Valid post',
      comments: [{ author: commenterId, text: 'x'.repeat(501) }],
    });
    await assert.rejects(
      () => tooLong.validate(),
      (err) => Boolean(err.errors?.['comments.0.text'])
    );
  });

  it('defines ObjectId references for author, likes, and comment author', () => {
    assert.equal(Post.schema.path('author').options.ref, 'User');
    assert.equal(Post.schema.path('likes').options.type[0].ref, 'User');
    assert.equal(Post.schema.path('comments').schema.path('author').options.ref, 'User');
  });

  it('defines feed sort index and compound author+createdAt index', () => {
    const indexes = Post.schema.indexes();
    assert.ok(indexes.some(([keys]) => keys.createdAt === -1 && Object.keys(keys).length === 1));
    assert.ok(
      indexes.some(([keys]) => keys.author === 1 && keys.createdAt === -1)
    );
  });
});

describe('Database Connection Module Guards', () => {
  it('refuses to connect safely when MONGODB_URI is missing', async () => {
    await assert.rejects(
      () => connectDB(''),
      (err) => err.code === 'MONGODB_URI_MISSING'
    );
    assert.equal(getDatabaseStatus().connected, false);
  });
});
