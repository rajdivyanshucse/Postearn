import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-only-jwt-secret-key-that-is-at-least-32-chars-long!';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

const { default: app } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
await import('../src/models/Post.js');
const { signAuthToken } = await import('../src/utils/tokenUtils.js');
const { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME } = await import('../src/utils/cookieUtils.js');

const TRUSTED_ORIGIN = 'http://localhost:5173';
const usersStore = new Map();
let txMode = 'supported'; // 'supported' | 'unsupported'
let failFollowerUpdate = false;
let lastTxStats = { started: 0, committed: 0, aborted: 0, ended: 0 };

const origStartSession = mongoose.startSession.bind(mongoose);
const origFindOneAndUpdate = User.findOneAndUpdate.bind(User);
const origFindById = User.findById.bind(User);
const origFindOne = User.findOne.bind(User);
const origFind = User.find.bind(User);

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

const cloneUser = (u) => ({
  ...u,
  followers: [...u.followers],
  following: [...u.following],
  profileImage: { ...u.profileImage },
});

const applyArrayUpdate = (doc, update) => {
  if (update.$addToSet) {
    for (const [k, v] of Object.entries(update.$addToSet)) {
      if (!doc[k].some((id) => id.toString() === v.toString())) {
        doc[k].push(v);
      }
    }
  }
  if (update.$pull) {
    for (const [k, v] of Object.entries(update.$pull)) {
      doc[k] = doc[k].filter((id) => id.toString() !== v.toString());
    }
  }
};

describe('Backend Follow / Unfollow System (Phase 14 — Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let aarav;
  let priya;
  let rohan;
  let aaravToken;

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

  before(async () => {
    mongoose.startSession = async () => {
      lastTxStats.started += 1;
      let txSnapshot = null;

      return {
        async withTransaction(fn) {
          if (txMode === 'unsupported') {
            const err = new Error('Transaction numbers are only allowed on a replica set member or mongos');
            err.code = 20;
            throw err;
          }
          // Snapshot store for rollback on abort
          txSnapshot = new Map([...usersStore.entries()].map(([k, v]) => [k, cloneUser(v)]));
          try {
            await fn();
            lastTxStats.committed += 1;
          } catch (err) {
            usersStore.clear();
            for (const [k, v] of txSnapshot.entries()) {
              usersStore.set(k, v);
            }
            lastTxStats.aborted += 1;
            throw err;
          }
        },
        async endSession() {
          lastTxStats.ended += 1;
        },
      };
    };

    User.findOneAndUpdate = (filter, update, opts = {}) => ({
      lean: async () => {
        const doc = usersStore.get(String(filter._id));
        if (!doc) return null;

        if (failFollowerUpdate && update.$addToSet?.following || (failFollowerUpdate && update.$pull?.following)) {
          throw new Error('Simulated follower document write failure');
        }

        const before = cloneUser(doc);
        applyArrayUpdate(doc, update);
        const after = cloneUser(doc);
        return opts.returnDocument === 'before' ? before : after;
      },
    });

    User.findById = (id) => {
      let sliceField = null;
      let sliceOpts = null;
      return {
        select(proj) {
          if (proj && typeof proj === 'object') {
            if (proj.followers?.$slice) {
              sliceField = 'followers';
              sliceOpts = proj.followers.$slice;
            } else if (proj.following?.$slice) {
              sliceField = 'following';
              sliceOpts = proj.following.$slice;
            }
          }
          return this;
        },
        lean: async () => {
          const doc = usersStore.get(String(id));
          if (!doc) return null;
          if (sliceField && sliceOpts) {
            const [skip, count] = sliceOpts;
            return {
              _id: doc._id,
              [sliceField]: doc[sliceField].slice(skip, skip + count),
            };
          }
          return cloneUser(doc);
        },
        then(resolve, reject) {
          return Promise.resolve(usersStore.get(String(id)) || null).then(resolve, reject);
        },
      };
    };

    User.findOne = (filter) => ({
      select() { return this; },
      lean: async () => {
        for (const u of usersStore.values()) {
          if (filter.username && u.username === filter.username) return cloneUser(u);
        }
        return null;
      },
      then(resolve, reject) {
        let found = null;
        for (const u of usersStore.values()) {
          if (filter.username && u.username === filter.username) {
            found = u;
            break;
          }
        }
        return Promise.resolve(found).then(resolve, reject);
      },
    });

    User.find = (filter) => ({
      select() { return this; },
      lean: async () => {
        const ids = filter._id?.$in || [];
        return ids
          .map((id) => usersStore.get(String(id)))
          .filter(Boolean)
          .map((u) => ({
            _id: u._id,
            name: u.name,
            username: u.username,
            profileImage: { url: u.profileImage?.url || '' },
          }));
      },
    });

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    txMode = 'supported';
    failFollowerUpdate = false;
    lastTxStats = { started: 0, committed: 0, aborted: 0, ended: 0 };

    const makeStored = (name, username, email, imgUrl = '') => {
      const doc = new User({
        name,
        username,
        email,
        password: 'HashedPassword123',
        followers: [],
        following: [],
        profileImage: { url: imgUrl, publicId: imgUrl ? 'internal/secret' : '' },
      });
      const plain = {
        _id: doc._id,
        name: doc.name,
        username: doc.username,
        email: doc.email,
        password: doc.password,
        bio: '',
        followers: [],
        following: [],
        profileImage: { url: imgUrl, publicId: imgUrl ? 'internal/secret' : '' },
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
      };
      usersStore.set(plain._id.toString(), plain);
      return plain;
    };

    aarav = makeStored('Aarav Sharma', 'aarav_sharma', 'aarav@example.com');
    priya = makeStored('Priya Verma', 'priya_v', 'priya@example.com', 'https://res.cloudinary.com/demo/image/upload/v1/priya.jpg');
    rohan = makeStored('Rohan Mehta', 'rohan_m', 'rohan@example.com');
    aaravToken = signAuthToken(aarav._id);
  });

  after(async () => {
    mongoose.startSession = origStartSession;
    User.findOneAndUpdate = origFindOneAndUpdate;
    User.findById = origFindById;
    User.findOne = origFindOne;
    User.find = origFind;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('keeps strictly two Mongoose models (Post and User)', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Conversation', 'Message', 'Post', 'User']);
  });

  it('follows and unfollows using transaction path, updates both users, and keeps repeated calls idempotent', async () => {
    const follow1 = await apiCall(`/api/users/${priya._id}/follow`, { method: 'POST' });
    assert.equal(follow1.res.status, 200);
    assert.equal(follow1.body.data.isFollowing, true);
    assert.equal(follow1.body.data.followersCount, 1);
    assert.equal(follow1.body.data.followingCount, 1);
    assert.equal(lastTxStats.committed, 1);
    assert.equal(lastTxStats.ended, 1);
    assert.equal(aarav.following.length, 1);
    assert.equal(priya.followers.length, 1);
    assert.equal(aarav.following[0].toString(), priya._id.toString());
    assert.equal(priya.followers[0].toString(), aarav._id.toString());

    // Duplicate follow -> no duplicate edge, counts unchanged
    const follow2 = await apiCall(`/api/users/${priya._id}/follow`, { method: 'POST' });
    assert.equal(follow2.res.status, 200);
    assert.equal(follow2.body.data.followersCount, 1);
    assert.equal(follow2.body.data.followingCount, 1);
    assert.equal(aarav.following.length, 1);
    assert.equal(priya.followers.length, 1);

    // Unfollow removes both sides
    const unfollow1 = await apiCall(`/api/users/${priya._id}/follow`, { method: 'DELETE' });
    assert.equal(unfollow1.res.status, 200);
    assert.equal(unfollow1.body.data.isFollowing, false);
    assert.equal(unfollow1.body.data.followersCount, 0);
    assert.equal(unfollow1.body.data.followingCount, 0);
    assert.equal(aarav.following.length, 0);
    assert.equal(priya.followers.length, 0);

    // Repeated unfollow -> safe no-op
    const unfollow2 = await apiCall(`/api/users/${priya._id}/follow`, { method: 'DELETE' });
    assert.equal(unfollow2.res.status, 200);
    assert.equal(unfollow2.body.data.followersCount, 0);
    assert.equal(unfollow2.body.data.followingCount, 0);
  });

  it('aborts transaction cleanly without mutating target when follower update fails', async () => {
    failFollowerUpdate = true;
    const res = await apiCall(`/api/users/${priya._id}/follow`, { method: 'POST' });
    assert.equal(res.res.status, 500);
    assert.equal(lastTxStats.aborted, 1);
    assert.equal(lastTxStats.ended, 1);
    assert.equal(usersStore.get(priya._id.toString()).followers.length, 0);
    assert.equal(usersStore.get(aarav._id.toString()).following.length, 0);
  });

  it('falls back to exact compensating rollback when transactions are unsupported (standalone mode)', async () => {
    txMode = 'unsupported';

    // Happy path fallback
    const ok = await apiCall(`/api/users/${priya._id}/follow`, { method: 'POST' });
    assert.equal(ok.res.status, 200);
    assert.equal(ok.body.data.followersCount, 1);
    assert.equal(priya.followers.length, 1);
    assert.equal(aarav.following.length, 1);

    // Failure on step 2 rolls back step 1 cleanly for a new edge
    failFollowerUpdate = true;
    const failed = await apiCall(`/api/users/${rohan._id}/follow`, { method: 'POST' });
    assert.equal(failed.res.status, 500);
    assert.equal(rohan.followers.length, 0);
    assert.equal(aarav.following.length, 1); // still only Priya
  });

  it('rejects unauthenticated, self-follow/unfollow, invalid ID, missing user, spoofed body, CSRF, and Origin', async () => {
    assert.equal((await apiCall(`/api/users/${priya._id}/follow`, { method: 'POST', auth: false })).res.status, 401);
    assert.equal((await apiCall(`/api/users/${priya._id}/followers`, { auth: false })).res.status, 401);
    assert.equal((await apiCall(`/api/users/${priya._id}/following`, { auth: false })).res.status, 401);

    const selfFollow = await apiCall(`/api/users/${aarav._id}/follow`, { method: 'POST' });
    assert.equal(selfFollow.res.status, 400);
    assert.equal(selfFollow.body.error.code, 'SELF_FOLLOW_NOT_ALLOWED');

    const selfUnfollow = await apiCall(`/api/users/${aarav._id}/follow`, { method: 'DELETE' });
    assert.equal(selfUnfollow.res.status, 400);
    assert.equal(selfUnfollow.body.error.code, 'SELF_FOLLOW_NOT_ALLOWED');

    const badId = await apiCall('/api/users/not-an-id/follow', { method: 'POST' });
    assert.equal(badId.res.status, 400);
    assert.equal(badId.body.error.code, 'INVALID_ID');

    const missing = await apiCall(`/api/users/${new mongoose.Types.ObjectId()}/follow`, { method: 'POST' });
    assert.equal(missing.res.status, 404);
    assert.equal(missing.body.error.code, 'USER_NOT_FOUND');

    const spoof = await apiCall(`/api/users/${priya._id}/follow`, {
      method: 'POST',
      body: { followerId: rohan._id.toString() },
    });
    assert.equal(spoof.res.status, 400);
    assert.equal(spoof.body.error.code, 'UNSUPPORTED_FOLLOW_FIELD');

    const noCsrf = await apiCall(`/api/users/${priya._id}/follow`, { method: 'POST', includeCsrf: false });
    assert.equal(noCsrf.res.status, 403);
    assert.equal(noCsrf.body.error.code, 'INVALID_CSRF_TOKEN');

    const badOrigin = await apiCall(`/api/users/${priya._id}/follow`, {
      method: 'POST',
      origin: 'https://evil.example.com',
    });
    assert.equal(badOrigin.res.status, 403);
  });

  it('paginates followers/following safely without exposing private fields and updates profile isFollowing', async () => {
    // Initially Aarav is not following Priya
    const profBefore = await apiCall('/api/profiles/priya_v');
    assert.equal(profBefore.res.status, 200);
    assert.equal(profBefore.body.data.user.isFollowing, false);
    assert.equal(profBefore.body.data.user.followersCount, 0);
    assert.equal('followers' in profBefore.body.data.user, false);

    // Aarav follows Priya and Rohan
    await apiCall(`/api/users/${priya._id}/follow`, { method: 'POST' });
    await apiCall(`/api/users/${rohan._id}/follow`, { method: 'POST' });

    const profAfter = await apiCall('/api/profiles/priya_v');
    assert.equal(profAfter.res.status, 200);
    assert.equal(profAfter.body.data.user.isFollowing, true);
    assert.equal(profAfter.body.data.user.followersCount, 1);

    // Own profile reports isFollowing: false
    const ownProf = await apiCall('/api/profiles/aarav_sharma');
    assert.equal(ownProf.body.data.user.isFollowing, false);
    assert.equal(ownProf.body.data.user.followingCount, 2);

    // Paginated following list (limit=1)
    const page1 = await apiCall(`/api/users/${aarav._id}/following?page=1&limit=1`);
    assert.equal(page1.res.status, 200);
    assert.deepEqual(page1.body.data.users.map((u) => u.username), ['priya_v']);
    assert.equal(page1.body.data.pagination.hasMore, true);
    assert.equal('password' in page1.body.data.users[0], false);
    assert.equal('email' in page1.body.data.users[0], false);
    assert.equal('followers' in page1.body.data.users[0], false);
    assert.equal('publicId' in page1.body.data.users[0].profileImage, false);

    const page2 = await apiCall(`/api/users/${aarav._id}/following?page=2&limit=1`);
    assert.equal(page2.res.status, 200);
    assert.deepEqual(page2.body.data.users.map((u) => u.username), ['rohan_m']);
    assert.equal(page2.body.data.pagination.hasMore, false);

    // Followers list for Priya
    const followers = await apiCall(`/api/users/${priya._id}/followers`);
    assert.equal(followers.res.status, 200);
    assert.deepEqual(followers.body.data.users.map((u) => u.username), ['aarav_sharma']);

    // Invalid pagination query
    const badPage = await apiCall(`/api/users/${priya._id}/followers?page=0`);
    assert.equal(badPage.res.status, 400);
    assert.equal(badPage.body.error.code, 'INVALID_PAGE');

    const badLimit = await apiCall(`/api/users/${priya._id}/followers?limit=abc`);
    assert.equal(badLimit.res.status, 400);
    assert.equal(badLimit.body.error.code, 'INVALID_LIMIT');
  });
});
