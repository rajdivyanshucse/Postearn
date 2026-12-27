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
let shouldFailDb = false;

const origUserFindById = User.findById.bind(User);
const origPostFindById = Post.findById.bind(Post);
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

describe('Backend Comments System (Phase 12 — Isolated HTTP Tests)', () => {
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
    return {
      csrfToken: body.data.csrfToken,
      csrfCookie: parseSetCookies(res).get(CSRF_COOKIE_NAME),
    };
  };

  const authedFetch = async (path, { method = 'GET', token = aaravToken, auth = true, includeCsrf = true, body = undefined, origin = TRUSTED_ORIGIN } = {}) => {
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

  before(async () => {
    User.findById = (id) => ({
      select() { return this; },
      then(resolve, reject) {
        return Promise.resolve(usersStore.get(String(id)) || null).then(resolve, reject);
      },
    });

    Post.findById = (id) => {
      let sliceOpts = null;
      let shouldPopulateAuthors = false;
      const chain = {
        select(proj) {
          if (proj && typeof proj === 'object' && proj.comments?.$slice) {
            sliceOpts = proj.comments.$slice;
          }
          return this;
        },
        populate(path) {
          if (path === 'comments.author') {
            shouldPopulateAuthors = true;
          }
          return this;
        },
        lean: async () => {
          if (shouldFailDb) {
            throw new Error('Simulated MongoDB failure');
          }
          const doc = postsStore.get(String(id));
          if (!doc) return null;
          let comments = [...doc.comments];
          if (sliceOpts) {
            const [skip, count] = sliceOpts;
            comments = comments.slice(skip, skip + count);
          }
          if (shouldPopulateAuthors) {
            comments = comments.map((c) => {
              const authorDoc = usersStore.get(c.author.toString());
              return {
                ...c,
                author: authorDoc
                  ? {
                      _id: authorDoc._id,
                      name: authorDoc.name,
                      username: authorDoc.username,
                      profileImage: { url: authorDoc.profileImage?.url || '' },
                    }
                  : null,
              };
            });
          }
          return { _id: doc._id, comments };
        },
      };
      return chain;
    };

    Post.findOneAndUpdate = (filter, update) => ({
      lean: async () => {
        if (shouldFailDb) {
          throw new Error('Simulated MongoDB failure');
        }
        const doc = postsStore.get(String(filter._id));
        if (!doc) return null;

        if (update.$push?.comments) {
          doc.comments.push(update.$push.comments);
          return { _id: doc._id, comments: doc.comments.map((c) => ({ _id: c._id })) };
        }

        if (update.$pull?.comments) {
          const elemMatch = filter.comments?.$elemMatch;
          const matchesOwner = doc.comments.some(
            (c) =>
              c._id.toString() === elemMatch._id.toString() &&
              c.author.toString() === elemMatch.author.toString()
          );
          if (!matchesOwner) return null;
          doc.comments = doc.comments.filter(
            (c) =>
              !(
                c._id.toString() === update.$pull.comments._id.toString() &&
                c.author.toString() === update.$pull.comments.author.toString()
              )
          );
          return { _id: doc._id, comments: doc.comments.map((c) => ({ _id: c._id })) };
        }

        return null;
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
            comments: doc.comments.map((c) => ({ _id: c._id })),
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
    shouldFailDb = false;

    aarav = new User({
      name: 'Aarav Sharma',
      username: 'aarav_sharma',
      email: 'aarav@example.com',
      password: 'HashedPassword123',
      profileImage: { url: 'https://res.cloudinary.com/demo/image/upload/v1/aarav.jpg', publicId: 'secret/1' },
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

    samplePost = {
      _id: new mongoose.Types.ObjectId(),
      author: priya._id,
      content: 'Nice post!',
      image: { url: '', publicId: '' },
      likes: [],
      comments: [],
      createdAt: new Date('2026-12-26T09:00:00.000Z'),
    };
    postsStore.set(samplePost._id.toString(), samplePost);
  });

  after(async () => {
    User.findById = origUserFindById;
    Post.findById = origPostFindById;
    Post.findOneAndUpdate = origPostFindOneAndUpdate;
    Post.find = origPostFind;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('keeps strictly two Mongoose models (Post and User)', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Conversation', 'Message', 'Post', 'User']);
  });

  it('adds a trimmed comment, derives author from req.userId, returns safe fields and updated commentCount', async () => {
    const { res, body } = await authedFetch(`/api/posts/${samplePost._id}/comments`, {
      method: 'POST',
      token: aaravToken,
      body: { text: '   This is a useful post!   ' },
    });

    assert.equal(res.status, 201);
    assert.equal(body.data.commentCount, 1);
    assert.equal(body.data.comment.text, 'This is a useful post!');
    assert.equal(body.data.comment.author._id, aarav._id.toString());
    assert.equal('password' in body.data.comment.author, false);
    assert.equal('email' in body.data.comment.author, false);
    assert.equal('publicId' in body.data.comment.author.profileImage, false);
    assert.equal(samplePost.comments.length, 1);
  });

  it('rejects unauthenticated, empty, whitespace, non-string, >500-char, and injected fields', async () => {
    const unauth = await authedFetch(`/api/posts/${samplePost._id}/comments`, {
      method: 'POST',
      auth: false,
      body: { text: 'No auth' },
    });
    assert.equal(unauth.res.status, 401);

    for (const payload of [
      {},
      { text: '' },
      { text: '    ' },
      { text: 999 },
      { text: 'x'.repeat(501) },
    ]) {
      const { res } = await authedFetch(`/api/posts/${samplePost._id}/comments`, {
        method: 'POST',
        body: payload,
      });
      assert.equal(res.status, 400);
    }

    const fakeId = new mongoose.Types.ObjectId().toString();
    for (const payload of [
      { text: 'Hi', author: fakeId },
      { text: 'Hi', userId: fakeId },
      { text: 'Hi', createdAt: '2020-01-01T00:00:00.000Z' },
    ]) {
      const { res, body } = await authedFetch(`/api/posts/${samplePost._id}/comments`, {
        method: 'POST',
        body: payload,
      });
      assert.equal(res.status, 400);
      assert.equal(body.error.code, 'UNSUPPORTED_COMMENT_FIELD');
    }
    assert.equal(samplePost.comments.length, 0);
  });

  it('returns 400 for invalid post/comment IDs and 404 for missing post or comment', async () => {
    const badPost = await authedFetch('/api/posts/invalid-id/comments', {
      method: 'POST',
      body: { text: 'Hello' },
    });
    assert.equal(badPost.res.status, 400);

    const missingPost = await authedFetch(`/api/posts/${new mongoose.Types.ObjectId()}/comments`, {
      method: 'POST',
      body: { text: 'Hello' },
    });
    assert.equal(missingPost.res.status, 404);
    assert.equal(missingPost.body.error.code, 'POST_NOT_FOUND');

    const badCommentId = await authedFetch(`/api/posts/${samplePost._id}/comments/bad-id`, {
      method: 'DELETE',
    });
    assert.equal(badCommentId.res.status, 400);

    const missingComment = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${new mongoose.Types.ObjectId()}`,
      { method: 'DELETE' }
    );
    assert.equal(missingComment.res.status, 404);
    assert.equal(missingComment.body.error.code, 'COMMENT_NOT_FOUND');
  });

  it('allows only comment author to delete (403 for others, even post owner) and returns updated commentCount', async () => {
    const added = await authedFetch(`/api/posts/${samplePost._id}/comments`, {
      method: 'POST',
      token: aaravToken,
      body: { text: 'Only Aarav can delete me' },
    });
    const commentId = added.body.data.comment._id;

    // Priya is the post owner, NOT the comment author -> must be 403
    const forbidden = await authedFetch(`/api/posts/${samplePost._id}/comments/${commentId}`, {
      method: 'DELETE',
      token: priyaToken,
    });
    assert.equal(forbidden.res.status, 403);
    assert.equal(forbidden.body.error.code, 'FORBIDDEN');
    assert.equal(samplePost.comments.length, 1);

    // Aarav deletes own comment -> 200
    const deleted = await authedFetch(`/api/posts/${samplePost._id}/comments/${commentId}`, {
      method: 'DELETE',
      token: aaravToken,
    });
    assert.equal(deleted.res.status, 200);
    assert.equal(deleted.body.data.commentCount, 0);
    assert.equal(samplePost.comments.length, 0);
  });

  it('lists comments chronologically with bounded pagination and safe authors, and exposes commentCount on feed', async () => {
    // Empty list
    const empty = await authedFetch(`/api/posts/${samplePost._id}/comments`);
    assert.equal(empty.res.status, 200);
    assert.deepEqual(empty.body.data.comments, []);
    assert.equal(empty.body.data.pagination.hasMore, false);

    // Add 3 comments
    for (const text of ['First', 'Second', 'Third']) {
      await authedFetch(`/api/posts/${samplePost._id}/comments`, {
        method: 'POST',
        token: aaravToken,
        body: { text },
      });
    }

    const page1 = await authedFetch(`/api/posts/${samplePost._id}/comments?page=1&limit=2`);
    assert.equal(page1.res.status, 200);
    assert.deepEqual(page1.body.data.comments.map((c) => c.text), ['First', 'Second']);
    assert.equal(page1.body.data.pagination.hasMore, true);
    assert.equal('password' in page1.body.data.comments[0].author, false);
    assert.equal('email' in page1.body.data.comments[0].author, false);

    const page2 = await authedFetch(`/api/posts/${samplePost._id}/comments?page=2&limit=2`);
    assert.equal(page2.res.status, 200);
    assert.deepEqual(page2.body.data.comments.map((c) => c.text), ['Third']);
    assert.equal(page2.body.data.pagination.hasMore, false);

    // Invalid pagination
    const badPage = await authedFetch(`/api/posts/${samplePost._id}/comments?page=0`);
    assert.equal(badPage.res.status, 400);

    // Feed includes commentCount, omits raw comments[]
    const feed = await authedFetch('/api/posts');
    assert.equal(feed.res.status, 200);
    assert.equal(feed.body.data.posts[0].commentCount, 3);
    assert.equal('comments' in feed.body.data.posts[0], false);
  });

  it('enforces CSRF/Origin and handles database failure cleanly', async () => {
    const noCsrf = await authedFetch(`/api/posts/${samplePost._id}/comments`, {
      method: 'POST',
      includeCsrf: false,
      body: { text: 'No CSRF' },
    });
    assert.equal(noCsrf.res.status, 403);
    assert.equal(noCsrf.body.error.code, 'INVALID_CSRF_TOKEN');

    const badOrigin = await authedFetch(`/api/posts/${samplePost._id}/comments`, {
      method: 'POST',
      origin: 'https://evil.example.com',
      body: { text: 'Bad origin' },
    });
    assert.equal(badOrigin.res.status, 403);

    shouldFailDb = true;
    const dbFail = await authedFetch(`/api/posts/${samplePost._id}/comments`);
    assert.equal(dbFail.res.status, 500);
  });
});
