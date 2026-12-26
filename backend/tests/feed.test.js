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
const { AUTH_COOKIE_NAME } = await import('../src/utils/cookieUtils.js');

const usersStore = new Map();
let postsStore = [];
let shouldFailDbQuery = false;

const origUserFindById = User.findById.bind(User);
const origPostFind = Post.find.bind(Post);

const comparePostsDesc = (a, b) => {
  const timeDiff = b.createdAt.getTime() - a.createdAt.getTime();
  if (timeDiff !== 0) return timeDiff;
  return b._id.toString().localeCompare(a._id.toString());
};

const matchesFilter = (doc, filter) => {
  if (!filter || !filter.$or) {
    return true;
  }
  const [olderDateCond, sameDateCond] = filter.$or;
  const targetTime = olderDateCond.createdAt.$lt.getTime();
  const targetId = sameDateCond._id.$lt.toString();
  const docTime = doc.createdAt.getTime();
  const docId = doc._id.toString();

  return docTime < targetTime || (docTime === targetTime && docId.localeCompare(targetId) < 0);
};

describe('Backend Public Social Feed API (GET /api/posts — Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let aarav;
  let priya;
  let aaravToken;

  const makePost = ({ content = '', image = { url: '', publicId: '' }, author, createdAt, idHex }) => {
    const _id = idHex ? new mongoose.Types.ObjectId(idHex) : new mongoose.Types.ObjectId();
    const doc = {
      _id,
      content,
      image,
      author: author._id,
      likes: [],
      comments: [],
      createdAt: new Date(createdAt),
      updatedAt: new Date(createdAt),
    };
    postsStore.push(doc);
    return doc;
  };

  const getFeed = async (query = '', { auth = true } = {}) => {
    const headers = auth ? { Cookie: `${AUTH_COOKIE_NAME}=${aaravToken}` } : {};
    const res = await fetch(`${baseUrl}/api/posts${query}`, { headers });
    return { res, body: await res.json() };
  };

  before(async () => {
    User.findById = (id) => ({
      select() { return this; },
      then(resolve, reject) {
        return Promise.resolve(usersStore.get(String(id)) || null).then(resolve, reject);
      },
    });

    Post.find = (filter) => {
      let maxLimit = 50;
      const chain = {
        sort() { return this; },
        limit(n) { maxLimit = n; return this; },
        select() { return this; },
        populate() { return this; },
        async lean() {
          if (shouldFailDbQuery) {
            throw new Error('Simulated MongoDB query failure');
          }
          const matched = postsStore
            .filter((doc) => matchesFilter(doc, filter))
            .sort(comparePostsDesc)
            .slice(0, maxLimit);

          return matched.map((doc) => {
            const authorDoc = usersStore.get(doc.author.toString());
            return {
              _id: doc._id,
              content: doc.content,
              image: { url: doc.image?.url || '' },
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
          });
        },
      };
      return chain;
    };

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    postsStore = [];
    shouldFailDbQuery = false;

    aarav = new User({
      name: 'Aarav Sharma',
      username: 'aarav_sharma',
      email: 'aarav@example.com',
      password: 'HashedPassword123',
      followers: [new mongoose.Types.ObjectId()],
      following: [new mongoose.Types.ObjectId()],
      profileImage: { url: 'https://res.cloudinary.com/demo/image/upload/v1/aarav.jpg', publicId: 'secret/aarav' },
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
  });

  after(async () => {
    User.findById = origUserFindById;
    Post.find = origPostFind;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('rejects unauthenticated GET /api/posts with 401', async () => {
    const { res, body } = await getFeed('', { auth: false });
    assert.equal(res.status, 401);
    assert.equal(body.error.code, 'AUTH_REQUIRED');
  });

  it('returns empty feed with hasMore: false and nextCursor: null', async () => {
    const { res, body } = await getFeed();
    assert.equal(res.status, 200);
    assert.deepEqual(body.data.posts, []);
    assert.deepEqual(body.data.pagination, {
      limit: 10,
      hasMore: false,
      nextCursor: null,
    });
  });

  it('returns posts from all users newest-first with safe author fields only', async () => {
    makePost({ content: 'Aarav text only', author: aarav, createdAt: '2026-12-26T06:00:00.000Z' });
    makePost({
      content: '',
      image: { url: 'https://res.cloudinary.com/demo/image/upload/v1/only.jpg', publicId: 'postearn/posts/only' },
      author: priya,
      createdAt: '2026-12-26T07:00:00.000Z',
    });
    makePost({
      content: 'Both text and image',
      image: { url: 'https://res.cloudinary.com/demo/image/upload/v1/both.png', publicId: 'postearn/posts/both' },
      author: aarav,
      createdAt: '2026-12-26T08:00:00.000Z',
    });

    const { res, body } = await getFeed();
    assert.equal(res.status, 200);
    assert.equal(body.data.posts.length, 3);
    assert.equal(body.data.posts[0].content, 'Both text and image');
    assert.equal(body.data.posts[1].content, '');
    assert.equal(body.data.posts[1].image.url, 'https://res.cloudinary.com/demo/image/upload/v1/only.jpg');
    assert.equal(body.data.posts[2].content, 'Aarav text only');

    for (const post of body.data.posts) {
      assert.equal('publicId' in post.image, false);
      assert.equal('password' in post.author, false);
      assert.equal('email' in post.author, false);
      assert.equal('followers' in post.author, false);
      assert.equal('following' in post.author, false);
      assert.equal('publicId' in post.author.profileImage, false);
    }
  });

  it('defaults limit to 10 and clamps maximum limit to 20', async () => {
    for (let i = 0; i < 25; i += 1) {
      makePost({
        content: `Post ${i}`,
        author: i % 2 === 0 ? aarav : priya,
        createdAt: new Date(Date.UTC(2026, 11, 26, 10, i)).toISOString(),
      });
    }

    const defaultRes = await getFeed();
    assert.equal(defaultRes.res.status, 200);
    assert.equal(defaultRes.body.data.posts.length, 10);
    assert.equal(defaultRes.body.data.pagination.limit, 10);
    assert.equal(defaultRes.body.data.pagination.hasMore, true);
    assert.ok(defaultRes.body.data.pagination.nextCursor);

    const cappedRes = await getFeed('?limit=99');
    assert.equal(cappedRes.res.status, 200);
    assert.equal(cappedRes.body.data.posts.length, 20);
    assert.equal(cappedRes.body.data.pagination.limit, 20);
    assert.equal(cappedRes.body.data.pagination.hasMore, true);
  });

  it('paginates deterministically with identical timestamps and zero duplicates/skips', async () => {
    const sameTimestamp = '2026-12-26T09:00:00.000Z';
    const ids = [
      '660000000000000000000001',
      '660000000000000000000002',
      '660000000000000000000003',
      '660000000000000000000004',
      '660000000000000000000005',
    ];
    for (const id of ids) {
      makePost({ content: `Same time ${id}`, author: aarav, createdAt: sameTimestamp, idHex: id });
    }

    const collected = [];
    let cursor = null;
    let guard = 0;

    do {
      const q = cursor ? `?limit=2&cursor=${encodeURIComponent(cursor)}` : '?limit=2';
      const { res, body } = await getFeed(q);
      assert.equal(res.status, 200);
      collected.push(...body.data.posts.map((p) => p._id));
      cursor = body.data.pagination.hasMore ? body.data.pagination.nextCursor : null;
      guard += 1;
    } while (cursor && guard < 10);

    assert.equal(collected.length, 5);
    assert.equal(new Set(collected).size, 5);
    assert.deepEqual(collected, [...ids].reverse());
  });

  it('rejects invalid limit and invalid cursor parameters with 400', async () => {
    for (const badQuery of [
      '?limit=0',
      '?limit=-3',
      '?limit=abc',
      '?cursor=not-valid-base64-json',
      `?cursor=${Buffer.from(JSON.stringify({ createdAt: 'not-a-date', id: 'bad' })).toString('base64url')}`,
    ]) {
      const { res, body } = await getFeed(badQuery);
      assert.equal(res.status, 400);
      assert.ok(['INVALID_LIMIT', 'INVALID_CURSOR'].includes(body.error.code));
    }
  });

  it('handles database query failures cleanly with 500', async () => {
    shouldFailDbQuery = true;
    const { res, body } = await getFeed();
    assert.equal(res.status, 500);
    assert.equal(body.success, false);
  });
});
