import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-only-jwt-secret-key-that-is-at-least-32-chars-long!';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

const { default: app } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { default: Post } = await import('../src/models/Post.js');
const { signAuthToken } = await import('../src/utils/tokenUtils.js');
const { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME } = await import('../src/utils/cookieUtils.js');

const TRUSTED_ORIGIN = 'http://localhost:5173';
const usersStore = new Map();
const postsStore = new Map();
const recordedUpdates = [];

const origUserFindById = User.findById.bind(User);
const origPostFindOneAndUpdate = Post.findOneAndUpdate.bind(Post);
const origPostFind = Post.find.bind(Post);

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

describe('Backend Like & Unlike System (Phase 11 — Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let aarav;
  let priya;
  let aaravToken;
  let priyaToken;
  let samplePost;

  const fetchCsrf = async () => {
    const res = await fetch(`${baseUrl}/api/auth/csrf-token`, {
      headers: { Origin: TRUSTED_ORIGIN },
    });
    const body = await res.json();
    const cookies = parseSetCookies(res);
    return {
      csrfToken: body.data.csrfToken,
      csrfCookie: cookies.get(CSRF_COOKIE_NAME),
    };
  };

  const likeReq = async (method, postId, { token = aaravToken, auth = true, includeCsrf = true, body = undefined } = {}) => {
    const { csrfToken, csrfCookie } = await fetchCsrf();
    const headers = { Origin: TRUSTED_ORIGIN };
    const cookies = [];
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) cookies.push(`${AUTH_COOKIE_NAME}=${token}`);
    if (includeCsrf) {
      headers['X-CSRF-Token'] = csrfToken;
      cookies.push(`${CSRF_COOKIE_NAME}=${csrfCookie}`);
    }
    if (cookies.length) headers.Cookie = cookies.join('; ');

    const res = await fetch(`${baseUrl}/api/posts/${postId}/like`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { res, body: await res.json() };
  };

  before(async () => {
    User.findById = (id) => ({
      select() { return this; },
      then(resolve, reject) {
        return Promise.resolve(usersStore.get(String(id)) || null).then(resolve, reject);
      },
    });

    // Simulate MongoDB atomic $addToSet and $pull on ObjectId arrays
    Post.findOneAndUpdate = (filter, update, options) => ({
      lean: async () => {
        recordedUpdates.push({ filter, update, options });
        const doc = postsStore.get(String(filter._id));
        if (!doc) return null;

        if (update.$addToSet?.likes) {
          const targetId = update.$addToSet.likes.toString();
          if (!doc.likes.some((id) => id.toString() === targetId)) {
            doc.likes.push(new mongoose.Types.ObjectId(targetId));
          }
        }
        if (update.$pull?.likes) {
          const targetId = update.$pull.likes.toString();
          doc.likes = doc.likes.filter((id) => id.toString() !== targetId);
        }

        return { _id: doc._id, likes: [...doc.likes] };
      },
    });

    Post.find = () => ({
      sort() { return this; },
      limit() { return this; },
      select() { return this; },
      populate() { return this; },
      lean: async () =>
        [...postsStore.values()].map((doc) => {
          const authorDoc = usersStore.get(doc.author.toString());
          return {
            _id: doc._id,
            content: doc.content,
            image: { url: '' },
            likes: [...doc.likes],
            author: {
              _id: authorDoc._id,
              name: authorDoc.name,
              username: authorDoc.username,
              profileImage: { url: '' },
            },
            createdAt: doc.createdAt,
          };
        }),
    });

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    postsStore.clear();
    recordedUpdates.length = 0;

    aarav = new User({
      name: 'Aarav Sharma',
      username: 'aarav_sharma',
      email: 'aarav@example.com',
      password: 'HashedPassword123',
    });
    priya = new User({
      name: 'Priya Verma',
      username: 'priya_v',
      email: 'priya@example.com',
      password: 'HashedPassword456',
    });
    usersStore.set(aarav._id.toString(), aarav);
    usersStore.set(priya._id.toString(), priya);

    aaravToken = signAuthToken(aarav._id);
    priyaToken = signAuthToken(priya._id);

    samplePost = {
      _id: new mongoose.Types.ObjectId(),
      author: priya._id,
      content: 'Great post!',
      image: { url: '', publicId: '' },
      likes: [],
      comments: [],
      createdAt: new Date('2026-12-26T09:00:00.000Z'),
    };
    postsStore.set(samplePost._id.toString(), samplePost);
  });

  after(async () => {
    User.findById = origUserFindById;
    Post.findOneAndUpdate = origPostFindOneAndUpdate;
    Post.find = origPostFind;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('keeps strictly two Mongoose models (Post and User)', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Conversation', 'Message', 'Post', 'User']);
  });

  it('likes and unlikes a post using atomic $addToSet / $pull and hides raw likes array', async () => {
    const liked = await likeReq('POST', samplePost._id.toString());
    assert.equal(liked.res.status, 200);
    assert.deepEqual(liked.body.data, {
      postId: samplePost._id.toString(),
      isLiked: true,
      likeCount: 1,
    });
    assert.equal('likes' in liked.body.data, false);
    assert.ok(recordedUpdates[0].update.$addToSet?.likes);

    const unliked = await likeReq('DELETE', samplePost._id.toString());
    assert.equal(unliked.res.status, 200);
    assert.deepEqual(unliked.body.data, {
      postId: samplePost._id.toString(),
      isLiked: false,
      likeCount: 0,
    });
    assert.ok(recordedUpdates[1].update.$pull?.likes);
  });

  it('is idempotent for duplicate likes and repeated unlikes (never duplicates or goes negative)', async () => {
    await likeReq('POST', samplePost._id.toString());
    const dupLike = await likeReq('POST', samplePost._id.toString());
    assert.equal(dupLike.res.status, 200);
    assert.equal(dupLike.body.data.likeCount, 1);
    assert.equal(dupLike.body.data.isLiked, true);
    assert.equal(samplePost.likes.length, 1);

    await likeReq('DELETE', samplePost._id.toString());
    const dupUnlike = await likeReq('DELETE', samplePost._id.toString());
    assert.equal(dupUnlike.res.status, 200);
    assert.equal(dupUnlike.body.data.likeCount, 0);
    assert.equal(dupUnlike.body.data.isLiked, false);
    assert.equal(samplePost.likes.length, 0);
  });

  it('supports multiple distinct users and concurrent like requests cleanly', async () => {
    const [r1, r2, r3] = await Promise.all([
      likeReq('POST', samplePost._id.toString(), { token: aaravToken }),
      likeReq('POST', samplePost._id.toString(), { token: aaravToken }),
      likeReq('POST', samplePost._id.toString(), { token: priyaToken }),
    ]);

    assert.equal(r1.res.status, 200);
    assert.equal(r2.res.status, 200);
    assert.equal(r3.res.status, 200);
    assert.equal(samplePost.likes.length, 2);
  });

  it('ignores any injected userId in request body and uses authenticated req.userId', async () => {
    const fakeUserId = new mongoose.Types.ObjectId().toString();
    const { res, body } = await likeReq('POST', samplePost._id.toString(), {
      token: aaravToken,
      body: { userId: fakeUserId },
    });

    assert.equal(res.status, 200);
    assert.equal(body.data.isLiked, true);
    assert.equal(samplePost.likes.length, 1);
    assert.equal(samplePost.likes[0].toString(), aarav._id.toString());
  });

  it('rejects unauthenticated requests, invalid post ID, nonexistent post, and missing CSRF', async () => {
    const unauth = await likeReq('POST', samplePost._id.toString(), { auth: false });
    assert.equal(unauth.res.status, 401);

    const invalidId = await likeReq('POST', 'not-an-object-id');
    assert.equal(invalidId.res.status, 400);
    assert.equal(invalidId.body.error.code, 'INVALID_ID');

    const missingPost = await likeReq('POST', new mongoose.Types.ObjectId().toString());
    assert.equal(missingPost.res.status, 404);
    assert.equal(missingPost.body.error.code, 'POST_NOT_FOUND');

    const noCsrf = await likeReq('POST', samplePost._id.toString(), { includeCsrf: false });
    assert.equal(noCsrf.res.status, 403);
    assert.equal(noCsrf.body.error.code, 'INVALID_CSRF_TOKEN');
  });

  it('computes accurate likeCount and per-user isLiked on GET /api/posts without exposing raw likes', async () => {
    samplePost.likes = [aarav._id];

    const aaravFeed = await fetch(`${baseUrl}/api/posts`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=${aaravToken}` },
    });
    const aaravBody = await aaravFeed.json();
    assert.equal(aaravFeed.status, 200);
    assert.equal(aaravBody.data.posts[0].likeCount, 1);
    assert.equal(aaravBody.data.posts[0].isLiked, true);
    assert.equal('likes' in aaravBody.data.posts[0], false);

    const priyaFeed = await fetch(`${baseUrl}/api/posts`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=${priyaToken}` },
    });
    const priyaBody = await priyaFeed.json();
    assert.equal(priyaFeed.status, 200);
    assert.equal(priyaBody.data.posts[0].likeCount, 1);
    assert.equal(priyaBody.data.posts[0].isLiked, false);
    assert.equal('likes' in priyaBody.data.posts[0], false);
  });
});
