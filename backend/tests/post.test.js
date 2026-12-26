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
const postsStore = [];

const origUserFindById = User.findById.bind(User);
const origPostCreate = Post.create.bind(Post);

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

describe('Backend Post Creation API (POST /api/posts — Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let authorUser;
  let authorToken;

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

  const createPostReq = async (payload, { auth = true, includeCsrf = true, origin = TRUSTED_ORIGIN } = {}) => {
    const { csrfToken, csrfCookie } = await fetchCsrf();
    const headers = { 'Content-Type': 'application/json' };
    const cookies = [];

    if (origin !== null) headers.Origin = origin;
    if (auth) cookies.push(`${AUTH_COOKIE_NAME}=${authorToken}`);
    if (includeCsrf) {
      headers['X-CSRF-Token'] = csrfToken;
      cookies.push(`${CSRF_COOKIE_NAME}=${csrfCookie}`);
    }
    if (cookies.length) headers.Cookie = cookies.join('; ');

    const res = await fetch(`${baseUrl}/api/posts`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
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

    Post.create = async (data) => {
      const doc = new Post(data);
      await doc.validate();
      const now = new Date();
      doc.createdAt = now;
      doc.updatedAt = now;
      postsStore.push(doc);
      return doc;
    };

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    postsStore.length = 0;

    authorUser = new User({
      name: 'Aarav Sharma',
      username: 'aarav_sharma',
      email: 'aarav@example.com',
      password: 'HashedPlaceholderPassword123',
      profileImage: {
        url: 'https://res.cloudinary.com/demo/image/upload/v1/aarav.jpg',
        publicId: 'internal/secret-id',
      },
    });
    usersStore.set(authorUser._id.toString(), authorUser);
    authorToken = signAuthToken(authorUser._id);
  });

  after(async () => {
    User.findById = origUserFindById;
    Post.create = origPostCreate;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('keeps strictly two Mongoose models (Post and User)', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Post', 'User']);
  });

  it('creates a trimmed text post, persists via Post model, and returns only safe fields', async () => {
    const { res, body } = await createPostReq({ content: '   Hello Postearn world!   ' });

    assert.equal(res.status, 201);
    assert.equal(body.success, true);
    assert.equal(postsStore.length, 1);

    const saved = postsStore[0];
    assert.equal(saved.author.toString(), authorUser._id.toString());
    assert.equal(saved.content, 'Hello Postearn world!');
    assert.deepEqual(saved.likes, []);
    assert.deepEqual(saved.comments, []);

    const returned = body.data.post;
    assert.equal(returned._id, saved._id.toString());
    assert.equal(returned.content, 'Hello Postearn world!');
    assert.deepEqual(returned.likes, []);
    assert.deepEqual(returned.comments, []);
    assert.ok(returned.createdAt);
    assert.deepEqual(returned.author, {
      _id: authorUser._id.toString(),
      name: 'Aarav Sharma',
      username: 'aarav_sharma',
      profileImage: { url: 'https://res.cloudinary.com/demo/image/upload/v1/aarav.jpg' },
    });
    assert.equal('password' in returned.author, false);
    assert.equal('email' in returned.author, false);
    assert.equal('publicId' in returned.author.profileImage, false);
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { res, body } = await createPostReq({ content: 'No auth' }, { auth: false });
    assert.equal(res.status, 401);
    assert.equal(body.error.code, 'AUTH_REQUIRED');
    assert.equal(postsStore.length, 0);
  });

  it('rejects missing, empty, whitespace-only, non-string, and >1000-char content', async () => {
    for (const payload of [
      {},
      { content: '' },
      { content: '     \n\t  ' },
      { content: 12345 },
      { content: ['array'] },
      { content: 'a'.repeat(1001) },
    ]) {
      const { res, body } = await createPostReq(payload);
      assert.equal(res.status, 400);
      assert.equal(body.error.code, 'VALIDATION_ERROR');
    }
    assert.equal(postsStore.length, 0);
  });

  it('accepts content of exactly 1000 characters', async () => {
    const maxText = 'x'.repeat(1000);
    const { res, body } = await createPostReq({ content: maxText });
    assert.equal(res.status, 201);
    assert.equal(body.data.post.content.length, 1000);
    assert.equal(postsStore.length, 1);
  });

  it('rejects attempted injection of author, userId, likes, comments, image, or timestamps', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    for (const payload of [
      { content: 'Valid', author: fakeId },
      { content: 'Valid', userId: fakeId },
      { content: 'Valid', likes: [fakeId] },
      { content: 'Valid', comments: [{ author: fakeId, text: 'Fake' }] },
      { content: 'Valid', image: { url: 'https://evil.example/img.png' } },
      { content: 'Valid', createdAt: '2020-01-01T00:00:00.000Z' },
    ]) {
      const { res, body } = await createPostReq(payload);
      assert.equal(res.status, 400);
      assert.equal(body.error.code, 'UNSUPPORTED_POST_FIELD');
    }
    assert.equal(postsStore.length, 0);
  });

  it('enforces CSRF token and trusted Origin header on POST /api/posts', async () => {
    const noCsrf = await createPostReq({ content: 'No CSRF' }, { includeCsrf: false });
    assert.equal(noCsrf.res.status, 403);
    assert.equal(noCsrf.body.error.code, 'INVALID_CSRF_TOKEN');

    const badOrigin = await createPostReq({ content: 'Bad origin' }, { origin: 'https://evil.example.com' });
    assert.equal(badOrigin.res.status, 403);

    const noOrigin = await createPostReq({ content: 'No origin' }, { origin: null });
    assert.equal(noOrigin.res.status, 403);
    assert.equal(noOrigin.body.error.code, 'UNTRUSTED_ORIGIN');

    assert.equal(postsStore.length, 0);
  });
});
