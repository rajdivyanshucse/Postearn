import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-only-jwt-secret-key-that-is-at-least-32-chars-long!';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

const { createPostRouter } = await import('../src/routes/postRoutes.js');
const { default: authRoutes } = await import('../src/routes/authRoutes.js');
const { errorHandler, notFoundHandler } = await import('../src/middleware/errorHandler.js');
const { default: User } = await import('../src/models/User.js');
const { default: Post } = await import('../src/models/Post.js');
const { signAuthToken } = await import('../src/utils/tokenUtils.js');
const { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME } = await import('../src/utils/cookieUtils.js');

const TRUSTED_ORIGIN = 'http://localhost:5173';
const usersStore = new Map();
const postsStore = new Map();
let deletedAssets = [];
let shouldFailDbDelete = false;
let deleteImageBehavior = 'ok'; // 'ok' | 'fail_return' | 'throw'

const origUserFindById = User.findById.bind(User);
const origPostFindById = Post.findById.bind(Post);
const origPostFindOneAndUpdate = Post.findOneAndUpdate.bind(Post);
const origPostFindOneAndDelete = Post.findOneAndDelete.bind(Post);

const parseSetCookies = (res) => {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const map = new Map();
  for (const header of raw) {
    const [pair] = header.split(';');
    const idx = pair.indexOf('=');
    map.set(pair.slice(0, idx).trim(), pair.slice(idx + 1).trim());
  }
  return map;
};

describe('Backend Post Management (Phase 16 — Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let aarav;
  let priya;
  let aaravToken;
  let priyaToken;
  let textPost;
  let imageTextPost;

  const buildTestApp = () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(cookieParser());
    testApp.use('/api/auth', authRoutes);
    testApp.use(
      '/api/posts',
      createPostRouter({
        deleteImage: async (publicId) => {
          deletedAssets.push(publicId);
          if (deleteImageBehavior === 'throw') {
            throw new Error('Simulated Cloudinary destroy exception');
          }
          if (deleteImageBehavior === 'fail_return') {
            return { ok: false };
          }
          return { ok: true };
        },
      })
    );
    testApp.use(notFoundHandler);
    testApp.use(errorHandler);
    return testApp;
  };

  const fetchCsrf = async () => {
    const res = await fetch(`${baseUrl}/api/auth/csrf-token`, {
      headers: { Origin: TRUSTED_ORIGIN },
    });
    const body = await res.json();
    return {
      csrfToken: body.data.csrfToken,
      csrfCookie: parseSetCookies(res).get(CSRF_COOKIE_NAME),
    };
  };

  const apiCall = async (
    path,
    {
      method = 'GET',
      token = aaravToken,
      auth = true,
      includeCsrf = true,
      origin = TRUSTED_ORIGIN,
      body = undefined,
    } = {}
  ) => {
    const headers = {};
    const cookies = [];
    if (origin !== null) headers.Origin = origin;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) cookies.push(`${AUTH_COOKIE_NAME}=${token}`);

    if (method !== 'GET' && includeCsrf) {
      const { csrfToken, csrfCookie } = await fetchCsrf();
      headers['X-CSRF-Token'] = csrfToken;
      cookies.push(`${CSRF_COOKIE_NAME}=${csrfCookie}`);
    }
    if (cookies.length) headers.Cookie = cookies.join('; ');

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { res, body: await res.json() };
  };

  const attachAuthor = (doc) => {
    const authorDoc = usersStore.get(doc.author.toString());
    return {
      _id: doc._id,
      content: doc.content,
      image: { url: doc.image?.url || '' },
      likes: [...doc.likes],
      comments: doc.comments.map((c) => ({ _id: c._id })),
      author: authorDoc
        ? {
            _id: authorDoc._id,
            name: authorDoc.name,
            username: authorDoc.username,
            profileImage: { url: authorDoc.profileImage?.url || '' },
          }
        : null,
      createdAt: doc.createdAt,
    };
  };

  before(async () => {
    User.findById = (id) => ({
      select() { return this; },
      then(resolve, reject) {
        return Promise.resolve(usersStore.get(String(id)) || null).then(resolve, reject);
      },
    });

    Post.findById = (id) => ({
      select() { return this; },
      populate() { return this; },
      lean: async () => {
        const doc = postsStore.get(String(id));
        if (!doc) return null;
        return {
          ...doc,
          image: { ...doc.image },
          likes: [...doc.likes],
          comments: doc.comments.map((c) => ({ _id: c._id })),
          author: doc.author,
        };
      },
    });

    // Fix populate() for getPostById
    Post.findById = (id) => {
      let shouldPopulate = false;
      return {
        select() { return this; },
        populate() { shouldPopulate = true; return this; },
        lean: async () => {
          const doc = postsStore.get(String(id));
          if (!doc) return null;
          if (shouldPopulate) return attachAuthor(doc);
          return {
            _id: doc._id,
            author: doc.author,
            content: doc.content,
            image: { ...doc.image },
          };
        },
      };
    };

    Post.findOneAndUpdate = (filter, update) => ({
      populate() { return this; },
      lean: async () => {
        const doc = postsStore.get(String(filter._id));
        if (!doc || doc.author.toString() !== filter.author.toString()) return null;
        if (update.$set && Object.hasOwn(update.$set, 'content')) {
          doc.content = update.$set.content;
        }
        return attachAuthor(doc);
      },
    });

    Post.findOneAndDelete = (filter) => ({
      select() { return this; },
      lean: async () => {
        if (shouldFailDbDelete) {
          throw new Error('Simulated MongoDB delete failure');
        }
        const doc = postsStore.get(String(filter._id));
        if (!doc || doc.author.toString() !== filter.author.toString()) return null;
        postsStore.delete(String(filter._id));
        return {
          _id: doc._id,
          image: { publicId: doc.image?.publicId || '' },
        };
      },
    });

    server = buildTestApp().listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    postsStore.clear();
    deletedAssets = [];
    shouldFailDbDelete = false;
    deleteImageBehavior = 'ok';

    aarav = new User({
      name: 'Aarav Sharma',
      username: 'aarav_sharma',
      email: 'aarav@example.com',
      password: 'HashedPassword123',
      profileImage: { url: '', publicId: '' },
    });
    priya = new User({
      name: 'Priya Verma',
      username: 'priya_v',
      email: 'priya@example.com',
      password: 'HashedPassword456',
      profileImage: { url: '', publicId: '' },
    });
    usersStore.set(aarav._id.toString(), aarav);
    usersStore.set(priya._id.toString(), priya);

    aaravToken = signAuthToken(aarav._id);
    priyaToken = signAuthToken(priya._id);

    textPost = {
      _id: new mongoose.Types.ObjectId(),
      author: aarav._id,
      content: 'Original text post',
      image: { url: '', publicId: '' },
      likes: [priya._id],
      comments: [{ _id: new mongoose.Types.ObjectId(), text: 'Hi' }],
      createdAt: new Date('2026-12-26T08:00:00.000Z'),
    };
    imageTextPost = {
      _id: new mongoose.Types.ObjectId(),
      author: aarav._id,
      content: 'Caption with photo',
      image: {
        url: 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg',
        publicId: 'postearn/posts/sample_123',
      },
      likes: [],
      comments: [],
      createdAt: new Date('2026-12-26T09:00:00.000Z'),
    };

    postsStore.set(textPost._id.toString(), textPost);
    postsStore.set(imageTextPost._id.toString(), imageTextPost);
  });

  after(async () => {
    User.findById = origUserFindById;
    Post.findById = origPostFindById;
    Post.findOneAndUpdate = origPostFindOneAndUpdate;
    Post.findOneAndDelete = origPostFindOneAndDelete;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('keeps strictly two Mongoose models (Post and User)', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Post', 'User']);
  });

  it('fetches a single post safely via GET /api/posts/:postId', async () => {
    const { res, body } = await apiCall(`/api/posts/${imageTextPost._id}`);
    assert.equal(res.status, 200);
    assert.equal(body.data.post.content, 'Caption with photo');
    assert.equal('publicId' in body.data.post.image, false);
    assert.equal('likes' in body.data.post, false);
    assert.equal('comments' in body.data.post, false);

    assert.equal((await apiCall('/api/posts/invalid-id')).res.status, 400);
    assert.equal((await apiCall(`/api/posts/${new mongoose.Types.ObjectId()}`)).res.status, 404);
  });

  it('edits own post, trims content, preserves image/likes/comments, and allows clearing text on image posts', async () => {
    const edited = await apiCall(`/api/posts/${textPost._id}`, {
      method: 'PATCH',
      body: { content: '   Updated text post   ' },
    });
    assert.equal(edited.res.status, 200);
    assert.equal(edited.body.data.post.content, 'Updated text post');
    assert.equal(edited.body.data.post.likeCount, 1);
    assert.equal(edited.body.data.post.commentCount, 1);
    assert.equal('likes' in edited.body.data.post, false);
    assert.equal('comments' in edited.body.data.post, false);

    // Image post can clear caption and remain valid image-only post
    const clearedCaption = await apiCall(`/api/posts/${imageTextPost._id}`, {
      method: 'PATCH',
      body: { content: '   ' },
    });
    assert.equal(clearedCaption.res.status, 200);
    assert.equal(clearedCaption.body.data.post.content, '');
    assert.equal(clearedCaption.body.data.post.image.url, 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg');
  });

  it('rejects unauthorized, missing, invalid, empty, >1000-char, and injected-field edit attempts', async () => {
    assert.equal((await apiCall(`/api/posts/${textPost._id}`, { method: 'PATCH', auth: false, body: { content: 'x' } })).res.status, 401);

    const otherEdit = await apiCall(`/api/posts/${textPost._id}`, {
      method: 'PATCH',
      token: priyaToken,
      body: { content: 'Tampered' },
    });
    assert.equal(otherEdit.res.status, 403);
    assert.equal(otherEdit.body.error.code, 'FORBIDDEN');
    assert.equal(textPost.content, 'Original text post');

    assert.equal((await apiCall(`/api/posts/${new mongoose.Types.ObjectId()}`, { method: 'PATCH', body: { content: 'x' } })).res.status, 404);
    assert.equal((await apiCall('/api/posts/bad-id', { method: 'PATCH', body: { content: 'x' } })).res.status, 400);

    // Empty / whitespace on text-only post rejected
    assert.equal((await apiCall(`/api/posts/${textPost._id}`, { method: 'PATCH', body: { content: '' } })).res.status, 400);
    assert.equal((await apiCall(`/api/posts/${textPost._id}`, { method: 'PATCH', body: { content: '   ' } })).res.status, 400);
    assert.equal((await apiCall(`/api/posts/${textPost._id}`, { method: 'PATCH', body: { content: 'a'.repeat(1001) } })).res.status, 400);

    // Spoofing / unsupported fields rejected
    for (const payload of [
      { content: 'ok', author: priya._id.toString() },
      { content: 'ok', likes: [] },
      { content: 'ok', comments: [] },
      { content: 'ok', image: { url: 'https://evil.example/x.jpg' } },
      { content: 'ok', createdAt: '2020-01-01T00:00:00.000Z' },
    ]) {
      const spoof = await apiCall(`/api/posts/${textPost._id}`, { method: 'PATCH', body: payload });
      assert.equal(spoof.res.status, 400);
      assert.equal(spoof.body.error.code, 'UNSUPPORTED_POST_FIELD');
    }

    assert.equal((await apiCall(`/api/posts/${textPost._id}`, { method: 'PATCH', includeCsrf: false, body: { content: 'x' } })).res.status, 403);
    assert.equal((await apiCall(`/api/posts/${textPost._id}`, { method: 'PATCH', origin: 'https://evil.example.com', body: { content: 'x' } })).res.status, 403);
  });

  it('deletes own post and cleans up Cloudinary asset; rejects unauthorized and missing deletions', async () => {
    // Non-owner rejected
    const forbidden = await apiCall(`/api/posts/${imageTextPost._id}`, {
      method: 'DELETE',
      token: priyaToken,
    });
    assert.equal(forbidden.res.status, 403);
    assert.equal(postsStore.has(imageTextPost._id.toString()), true);
    assert.deepEqual(deletedAssets, []);

    assert.equal((await apiCall(`/api/posts/${new mongoose.Types.ObjectId()}`, { method: 'DELETE' })).res.status, 404);
    assert.equal((await apiCall('/api/posts/bad-id', { method: 'DELETE' })).res.status, 400);

    // Owner delete with image -> deletes DB and Cloudinary
    const delImg = await apiCall(`/api/posts/${imageTextPost._id}`, { method: 'DELETE' });
    assert.equal(delImg.res.status, 200);
    assert.equal(delImg.body.data.postId, imageTextPost._id.toString());
    assert.equal('mediaCleanupPending' in delImg.body.data, false);
    assert.equal(postsStore.has(imageTextPost._id.toString()), false);
    assert.deepEqual(deletedAssets, ['postearn/posts/sample_123']);
    assert.equal(JSON.stringify(delImg.body).includes('sample_123'), false);
  });

  it('handles Cloudinary cleanup failure safely after DB delete without leaking publicId', async () => {
    deleteImageBehavior = 'throw';
    const res = await apiCall(`/api/posts/${imageTextPost._id}`, { method: 'DELETE' });
    assert.equal(res.res.status, 200);
    assert.equal(res.body.data.mediaCleanupPending, true);
    assert.equal(postsStore.has(imageTextPost._id.toString()), false);
    assert.equal(JSON.stringify(res.body).includes('sample_123'), false);
  });

  it('does not delete Cloudinary asset when MongoDB delete fails', async () => {
    shouldFailDbDelete = true;
    const res = await apiCall(`/api/posts/${imageTextPost._id}`, { method: 'DELETE' });
    assert.equal(res.res.status, 500);
    assert.equal(postsStore.has(imageTextPost._id.toString()), true);
    assert.deepEqual(deletedAssets, []);
  });
});
