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

const origFindOne = User.findOne.bind(User);
const origFindById = User.findById.bind(User);

const makeFakeQuery = (result) => ({
  select() {
    return this;
  },
  lean() {
    return Promise.resolve(result);
  },
  then(resolve, reject) {
    return Promise.resolve(result).then(resolve, reject);
  },
});

const createStoredUser = ({ name, username, email, bio = '', followers = [], following = [], profileImage = { url: '', publicId: '' } }) => {
  const doc = new User({
    name,
    username,
    email,
    password: 'HashedPlaceholderPassword123',
    bio,
    followers,
    following,
    profileImage,
  });
  doc.createdAt = new Date('2026-12-01T10:00:00.000Z');
  doc.updatedAt = new Date('2026-12-01T10:00:00.000Z');
  doc.save = async function saveStub() {
    await this.validate();
    for (const other of usersStore.values()) {
      if (other._id.toString() !== this._id.toString() && other.username === this.username) {
        const err = new Error('Duplicate username');
        err.code = 11000;
        err.keyPattern = { username: 1 };
        throw err;
      }
    }
    this.updatedAt = new Date();
    usersStore.set(this._id.toString(), this);
    return this;
  };
  usersStore.set(doc._id.toString(), doc);
  return doc;
};

const patchUserModel = () => {
  User.findOne = (query) => {
    let found = null;
    for (const user of usersStore.values()) {
      const usernameMatches = !query.username || user.username === query.username;
      const notSameId = !query._id?.$ne || user._id.toString() !== query._id.$ne.toString();
      if (usernameMatches && notSameId) {
        found = user;
        break;
      }
    }
    return makeFakeQuery(found);
  };

  User.findById = (id) => makeFakeQuery(usersStore.get(String(id)) || null);
};

const restoreUserModel = () => {
  User.findOne = origFindOne;
  User.findById = origFindById;
};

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

describe('Backend Profile APIs (Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let aarav;
  let priya;
  let aaravToken;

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

  const patchMe = async (payload, { auth = true, includeCsrf = true } = {}) => {
    const { csrfToken, csrfCookie } = await fetchCsrf();
    const headers = {
      'Content-Type': 'application/json',
      Origin: TRUSTED_ORIGIN,
    };
    const cookies = [];
    if (auth) cookies.push(`${AUTH_COOKIE_NAME}=${aaravToken}`);
    if (includeCsrf) {
      headers['X-CSRF-Token'] = csrfToken;
      cookies.push(`${CSRF_COOKIE_NAME}=${csrfCookie}`);
    }
    if (cookies.length) headers.Cookie = cookies.join('; ');

    const res = await fetch(`${baseUrl}/api/profiles/me`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload),
    });
    return { res, body: await res.json() };
  };

  before(async () => {
    patchUserModel();
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    const dummyFollowerId = new mongoose.Types.ObjectId();
    const dummyFollowingId = new mongoose.Types.ObjectId();
    aarav = createStoredUser({
      name: 'Aarav Sharma',
      username: 'aarav_sharma',
      email: 'aarav@example.com',
      bio: 'Hello world',
      followers: [dummyFollowerId],
      following: [dummyFollowingId],
      profileImage: { url: 'https://res.cloudinary.com/demo/image/upload/v1/aarav.jpg', publicId: 'internal/id' },
    });
    priya = createStoredUser({
      name: 'Priya Verma',
      username: 'priya_v',
      email: 'priya@example.com',
      bio: 'Designer',
      followers: [aarav._id],
      following: [],
    });
    aaravToken = signAuthToken(aarav._id);
  });

  after(async () => {
    restoreUserModel();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('keeps strictly two Mongoose models (User and Post)', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Conversation', 'Message', 'Post', 'User']);
  });

  it('fetches existing public profile with normalized username and excludes sensitive fields & raw arrays', async () => {
    const res = await fetch(`${baseUrl}/api/profiles/${encodeURIComponent('  PRIYA_V  ')}`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=${aaravToken}` },
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.data.user.username, 'priya_v');
    assert.equal(body.data.user.name, 'Priya Verma');
    assert.equal(body.data.user.followersCount, 1);
    assert.equal(body.data.user.followingCount, 0);
    assert.ok(body.data.user.createdAt);
    assert.equal('password' in body.data.user, false);
    assert.equal('email' in body.data.user, false);
    assert.equal('followers' in body.data.user, false);
    assert.equal('following' in body.data.user, false);
  });

  it('returns 404 for nonexistent profile', async () => {
    const res = await fetch(`${baseUrl}/api/profiles/does_not_exist`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=${aaravToken}` },
    });
    assert.equal(res.status, 404);
    assert.equal((await res.json()).error.code, 'USER_NOT_FOUND');
  });

  it('rejects unauthenticated access to profile endpoints with 401', async () => {
    const pub = await fetch(`${baseUrl}/api/profiles/priya_v`);
    assert.equal(pub.status, 401);

    const me = await fetch(`${baseUrl}/api/profiles/me`);
    assert.equal(me.status, 401);

    const { res } = await patchMe({ bio: 'Updated' }, { auth: false });
    assert.equal(res.status, 401);
  });

  it('fetches own profile via GET /api/profiles/me without sensitive fields or arrays', async () => {
    const res = await fetch(`${baseUrl}/api/profiles/me`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=${aaravToken}` },
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.data.user._id, aarav._id.toString());
    assert.equal(body.data.user.followersCount, 1);
    assert.equal(body.data.user.followingCount, 1);
    assert.equal(body.data.user.profileImage.url, 'https://res.cloudinary.com/demo/image/upload/v1/aarav.jpg');
    assert.equal('publicId' in body.data.user.profileImage, false);
    assert.equal('password' in body.data.user, false);
    assert.equal('followers' in body.data.user, false);
    assert.equal('following' in body.data.user, false);
  });

  it('updates allowed fields (name, username, bio) and normalizes values', async () => {
    const { res, body } = await patchMe({
      name: '  Aarav S.  ',
      username: '  Aarav_New  ',
      bio: '  Building Postearn  ',
    });

    assert.equal(res.status, 200);
    assert.equal(body.data.user.name, 'Aarav S.');
    assert.equal(body.data.user.username, 'aarav_new');
    assert.equal(body.data.user.bio, 'Building Postearn');
    assert.equal('password' in body.data.user, false);
    assert.equal('followers' in body.data.user, false);
    assert.equal('following' in body.data.user, false);
  });

  it('rejects invalid name, invalid/reserved username, and bio > 200 chars', async () => {
    const badName = await patchMe({ name: 'A' });
    assert.equal(badName.res.status, 400);

    const badUsername = await patchMe({ username: 'bad-name!' });
    assert.equal(badUsername.res.status, 400);

    const reservedUsername = await patchMe({ username: 'profile' });
    assert.equal(reservedUsername.res.status, 400);

    const badBio = await patchMe({ bio: 'x'.repeat(201) });
    assert.equal(badBio.res.status, 400);
  });

  it('rejects duplicate username with 409', async () => {
    const { res, body } = await patchMe({ username: 'priya_v' });
    assert.equal(res.status, 409);
    assert.equal(body.error.code, 'DUPLICATE_USERNAME');
  });

  it('rejects empty update payload and attempts to modify email, password, followers, following, or profileImage', async () => {
    const empty = await patchMe({});
    assert.equal(empty.res.status, 400);
    assert.equal(empty.body.error.code, 'EMPTY_PROFILE_UPDATE');

    for (const payload of [
      { email: 'hacker@example.com' },
      { password: 'NewPassword123' },
      { followers: [priya._id.toString()] },
      { following: [priya._id.toString()] },
      { name: 'Valid Name', profileImage: { url: 'https://evil.example/img.png' } },
    ]) {
      const attempt = await patchMe(payload);
      assert.equal(attempt.res.status, 400);
      assert.equal(attempt.body.error.code, 'UNSUPPORTED_PROFILE_FIELD');
    }

    assert.equal(aarav.email, 'aarav@example.com');
    assert.equal(priya.username, 'priya_v');
  });

  it('enforces CSRF token on PATCH /api/profiles/me', async () => {
    const { res, body } = await patchMe({ bio: 'No CSRF' }, { includeCsrf: false });
    assert.equal(res.status, 403);
    assert.equal(body.error.code, 'INVALID_CSRF_TOKEN');
  });
});
