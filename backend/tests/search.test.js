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
const { escapeRegex } = await import('../src/utils/searchValidators.js');

const usersStore = new Map();
let postsStore = [];
let shouldFailDb = false;

const origUserFindById = User.findById.bind(User);
const origUserFind = User.find.bind(User);
const origPostFind = Post.find.bind(Post);

const matchesRegex = (value, regex) => typeof value === 'string' && regex.test(value);

const sortNewest = (docs) =>
  [...docs].sort((a, b) => {
    const t = b.createdAt.getTime() - a.createdAt.getTime();
    if (t !== 0) return t;
    return b._id.toString().localeCompare(a._id.toString());
  });

describe('Backend Search & Discovery API (Phase 15 — Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let aarav;
  let divya;
  let priya;
  let aaravToken;

  const getSearch = async (path, { auth = true } = {}) => {
    const headers = auth ? { Cookie: `${AUTH_COOKIE_NAME}=${aaravToken}` } : {};
    const res = await fetch(`${baseUrl}${path}`, { headers });
    return { res, body: await res.json() };
  };

  before(async () => {
    User.findById = (id) => ({
      select() { return this; },
      then(resolve, reject) {
        return Promise.resolve(usersStore.get(String(id)) || null).then(resolve, reject);
      },
    });

    User.find = (filter) => {
      let skipCount = 0;
      let limitCount = 50;
      return {
        sort() { return this; },
        skip(n) { skipCount = n; return this; },
        limit(n) { limitCount = n; return this; },
        select() { return this; },
        async lean() {
          if (shouldFailDb) throw new Error('Simulated MongoDB user search failure');
          const excludedId = filter._id?.$ne?.toString();
          const orClauses = filter.$or || [];
          const matched = [...usersStore.values()].filter((u) => {
            if (excludedId && u._id.toString() === excludedId) return false;
            return orClauses.some((clause) => {
              if (clause.username instanceof RegExp) return matchesRegex(u.username, clause.username);
              if (clause.name instanceof RegExp) return matchesRegex(u.name, clause.name);
              return false;
            });
          });
          return sortNewest(matched)
            .slice(skipCount, skipCount + limitCount)
            .map((u) => ({
              _id: u._id,
              name: u.name,
              username: u.username,
              profileImage: { url: u.profileImage?.url || '' },
              followers: [...u.followers],
              following: [...u.following],
            }));
        },
      };
    };

    Post.find = (filter) => {
      let skipCount = 0;
      let limitCount = 50;
      return {
        sort() { return this; },
        skip(n) { skipCount = n; return this; },
        limit(n) { limitCount = n; return this; },
        select() { return this; },
        populate() { return this; },
        async lean() {
          if (shouldFailDb) throw new Error('Simulated MongoDB post search failure');
          const contentCond = filter.content;
          const matched = postsStore.filter((p) => {
            if (!contentCond) return true;
            if (contentCond.$type === 'string' && typeof p.content !== 'string') return false;
            if ('$ne' in contentCond && p.content === contentCond.$ne) return false;
            if (contentCond.$regex instanceof RegExp && !contentCond.$regex.test(p.content)) return false;
            return true;
          });
          return sortNewest(matched)
            .slice(skipCount, skipCount + limitCount)
            .map((p) => {
              const authorDoc = usersStore.get(p.author.toString());
              return {
                _id: p._id,
                content: p.content,
                image: { url: p.image?.url || '' },
                likes: [...p.likes],
                comments: p.comments.map((c) => ({ _id: c._id })),
                author: authorDoc
                  ? {
                      _id: authorDoc._id,
                      name: authorDoc.name,
                      username: authorDoc.username,
                      profileImage: { url: authorDoc.profileImage?.url || '' },
                    }
                  : null,
                createdAt: p.createdAt,
              };
            });
        },
      };
    };

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    postsStore = [];
    shouldFailDb = false;

    const mkUser = (name, username, email, createdAt, followers = [], following = []) => {
      const doc = new User({
        name,
        username,
        email,
        password: 'HashedPassword123',
        profileImage: { url: '', publicId: 'internal/secret' },
        followers,
        following,
      });
      const plain = {
        _id: doc._id,
        name: doc.name,
        username: doc.username,
        email: doc.email,
        password: doc.password,
        profileImage: { url: '', publicId: 'internal/secret' },
        followers,
        following,
        createdAt: new Date(createdAt),
      };
      usersStore.set(plain._id.toString(), plain);
      return plain;
    };

    aarav = mkUser('Aarav Sharma', 'aarav_sharma', 'aarav@example.com', '2026-12-01T10:00:00.000Z');
    divya = mkUser('Divyanshu Raj', 'div_raj', 'div@example.com', '2026-12-02T10:00:00.000Z', [aarav._id]);
    priya = mkUser('Priya Divya', 'priya_v', 'priya@example.com', '2026-12-03T10:00:00.000Z');
    aaravToken = signAuthToken(aarav._id);

    postsStore = [
      {
        _id: new mongoose.Types.ObjectId(),
        author: divya._id,
        content: 'Building with React.js and Vite!',
        image: { url: 'https://res.cloudinary.com/demo/image/upload/v1/react.jpg', publicId: 'secret/1' },
        likes: [aarav._id],
        comments: [{ _id: new mongoose.Types.ObjectId(), text: 'Nice!' }],
        createdAt: new Date('2026-12-26T09:00:00.000Z'),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        author: priya._id,
        content: 'Learning C++ and regex (.*) safely',
        image: { url: '', publicId: '' },
        likes: [],
        comments: [],
        createdAt: new Date('2026-12-26T08:00:00.000Z'),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        author: priya._id,
        content: '',
        image: { url: 'https://res.cloudinary.com/demo/image/upload/v1/only.jpg', publicId: 'secret/2' },
        likes: [],
        comments: [],
        createdAt: new Date('2026-12-26T07:00:00.000Z'),
      },
    ];
  });

  after(async () => {
    User.findById = origUserFindById;
    User.find = origUserFind;
    Post.find = origPostFind;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('keeps strictly two Mongoose models (Post and User)', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Conversation', 'Message', 'Post', 'User']);
  });

  it('requires authentication on both search endpoints', async () => {
    assert.equal((await getSearch('/api/search/users?q=div', { auth: false })).res.status, 401);
    assert.equal((await getSearch('/api/search/posts?q=react', { auth: false })).res.status, 401);
  });

  it('rejects missing, empty, whitespace, >100-char queries and invalid pagination', async () => {
    for (const path of [
      '/api/search/users',
      '/api/search/users?q=',
      '/api/search/users?q=%20%20%20',
      `/api/search/users?q=${'a'.repeat(101)}`,
      '/api/search/posts',
      '/api/search/posts?q=%20',
      `/api/search/posts?q=${'b'.repeat(101)}`,
    ]) {
      const { res, body } = await getSearch(path);
      assert.equal(res.status, 400);
      assert.equal(body.error.code, 'VALIDATION_ERROR');
    }

    assert.equal((await getSearch('/api/search/users?q=div&page=0')).res.status, 400);
    assert.equal((await getSearch('/api/search/users?q=div&limit=abc')).res.status, 400);
    assert.equal((await getSearch('/api/search/posts?q=react&page=-1')).res.status, 400);
    assert.equal((await getSearch('/api/search/posts?q=react&limit=0')).res.status, 400);
  });

  it('searches users case-insensitively by username and name, excludes current user, computes isFollowing, and hides private fields', async () => {
    const res = await getSearch('/api/search/users?q=DIV');
    assert.equal(res.res.status, 200);
    assert.equal(res.body.data.users.length, 2);
    // Priya Divya matched by name, Divyanshu Raj matched by both
    assert.deepEqual(res.body.data.users.map((u) => u.username), ['priya_v', 'div_raj']);
    assert.equal(res.body.data.users[0].isFollowing, false);
    assert.equal(res.body.data.users[1].isFollowing, true);
    assert.equal(res.body.data.users[1].followersCount, 1);

    for (const u of res.body.data.users) {
      assert.equal('password' in u, false);
      assert.equal('email' in u, false);
      assert.equal('followers' in u, false);
      assert.equal('following' in u, false);
      assert.equal('publicId' in u.profileImage, false);
    }

    // Current user (Aarav) excluded even when searching exact username
    const selfSearch = await getSearch('/api/search/users?q=aarav');
    assert.equal(selfSearch.res.status, 200);
    assert.deepEqual(selfSearch.body.data.users, []);

    // Pagination boundary (limit=1)
    const p1 = await getSearch('/api/search/users?q=div&page=1&limit=1');
    assert.equal(p1.body.data.users.length, 1);
    assert.equal(p1.body.data.pagination.hasMore, true);
    const p2 = await getSearch('/api/search/users?q=div&page=2&limit=1');
    assert.equal(p2.body.data.users.length, 1);
    assert.equal(p2.body.data.pagination.hasMore, false);
  });

  it('searches post content case-insensitively, excludes image-only posts, escapes regex metacharacters, and returns safe fields', async () => {
    const reactRes = await getSearch('/api/search/posts?q=REACT');
    assert.equal(reactRes.res.status, 200);
    assert.equal(reactRes.body.data.posts.length, 1);
    const post = reactRes.body.data.posts[0];
    assert.equal(post.content, 'Building with React.js and Vite!');
    assert.equal(post.likeCount, 1);
    assert.equal(post.isLiked, true);
    assert.equal(post.commentCount, 1);
    assert.equal('likes' in post, false);
    assert.equal('comments' in post, false);
    assert.equal('publicId' in post.image, false);
    assert.equal('password' in post.author, false);
    assert.equal('email' in post.author, false);

    // Regex metacharacters matched literally (C++ and (.*))
    assert.equal(escapeRegex('c++ (.*)'), 'c\\+\\+ \\(\\.\\*\\)');
    const cppRes = await getSearch(`/api/search/posts?q=${encodeURIComponent('C++')}`);
    assert.equal(cppRes.res.status, 200);
    assert.equal(cppRes.body.data.posts.length, 1);

    const wildcardRes = await getSearch(`/api/search/posts?q=${encodeURIComponent('.*')}`);
    assert.equal(wildcardRes.res.status, 200);
    // Matches ONLY the post literally containing "(.*)", NOT all posts
    assert.equal(wildcardRes.body.data.posts.length, 1);
    assert.match(wildcardRes.body.data.posts[0].content, /\(\.\*\)/);

    // Image-only post never matches text search
    const imgOnlyRes = await getSearch('/api/search/posts?q=only.jpg');
    assert.equal(imgOnlyRes.res.status, 200);
    assert.deepEqual(imgOnlyRes.body.data.posts, []);
  });

  it('handles database failures cleanly with 500', async () => {
    shouldFailDb = true;
    assert.equal((await getSearch('/api/search/users?q=div')).res.status, 500);
    assert.equal((await getSearch('/api/search/posts?q=react')).res.status, 500);
  });
});
