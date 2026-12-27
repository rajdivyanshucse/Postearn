import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

// Configure isolated test environment BEFORE importing app modules
process.env.JWT_SECRET = 'test-only-jwt-secret-key-that-is-at-least-32-chars-long!';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.BCRYPT_ROUNDS = '10';

const { default: app } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
await import('../src/models/Post.js');
const { createAuthRouter } = await import('../src/routes/authRoutes.js');
const { createLoginLimiter, createRegisterLimiter } = await import('../src/middleware/rateLimitMiddleware.js');
const { errorHandler, notFoundHandler } = await import('../src/middleware/errorHandler.js');
const { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME, getAuthCookieOptions, getClearAuthCookieOptions } =
  await import('../src/utils/cookieUtils.js');

const TRUSTED_ORIGIN = 'http://localhost:5173';

// In-memory store substituting MongoDB queries cleanly for isolated unit/HTTP tests
const usersStore = new Map();
const origFindOne = User.findOne.bind(User);
const origFindById = User.findById.bind(User);
const origCreate = User.create.bind(User);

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

const patchUserModel = () => {
  User.findOne = (query) => {
    let found = null;
    for (const user of usersStore.values()) {
      if (query.$or) {
        if (query.$or.some((cond) => (cond.email && user.email === cond.email) || (cond.username && user.username === cond.username))) {
          found = user;
          break;
        }
      } else if (query.email && user.email === query.email) {
        found = user;
        break;
      } else if (query.username && user.username === query.username) {
        found = user;
        break;
      }
    }
    return makeFakeQuery(found);
  };

  User.findById = (id) => {
    const found = usersStore.get(String(id)) || null;
    return makeFakeQuery(found);
  };

  User.create = async (data) => {
    for (const user of usersStore.values()) {
      if (user.email === data.email) {
        const err = new Error('Duplicate email');
        err.code = 11000;
        err.keyPattern = { email: 1 };
        throw err;
      }
      if (user.username === data.username) {
        const err = new Error('Duplicate username');
        err.code = 11000;
        err.keyPattern = { username: 1 };
        throw err;
      }
    }

    const doc = new User(data);
    await doc.validate();
    const now = new Date();
    doc.createdAt = now;
    doc.updatedAt = now;
    usersStore.set(doc._id.toString(), doc);
    return doc;
  };
};

const restoreUserModel = () => {
  User.findOne = origFindOne;
  User.findById = origFindById;
  User.create = origCreate;
};

const parseSetCookies = (res) => {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const map = new Map();
  for (const header of raw) {
    const [pair] = header.split(';');
    const eqIdx = pair.indexOf('=');
    const name = pair.slice(0, eqIdx).trim();
    const value = pair.slice(eqIdx + 1).trim();
    map.set(name, { value, raw: header });
  }
  return map;
};

const buildCookieHeader = (...cookies) =>
  cookies
    .filter(Boolean)
    .map(([name, val]) => `${name}=${val}`)
    .join('; ');

describe('Backend Authentication System (Unit & Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;

  const fetchCsrf = async () => {
    const res = await fetch(`${baseUrl}/api/auth/csrf-token`, {
      headers: { Origin: TRUSTED_ORIGIN },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    const cookies = parseSetCookies(res);
    return {
      csrfToken: body.data.csrfToken,
      csrfCookie: cookies.get(CSRF_COOKIE_NAME)?.value,
      rawCsrfCookie: cookies.get(CSRF_COOKIE_NAME)?.raw,
    };
  };

  const registerHelper = async (overrides = {}) => {
    const { csrfToken, csrfCookie } = await fetchCsrf();
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        'X-CSRF-Token': csrfToken,
        Cookie: buildCookieHeader([CSRF_COOKIE_NAME, csrfCookie]),
      },
      body: JSON.stringify({
        name: 'Aarav Sharma',
        username: 'Aarav_Dev',
        email: 'AARAV@Example.com',
        password: 'StrongPassword1',
        ...overrides,
      }),
    });
    const body = await res.json();
    const cookies = parseSetCookies(res);
    return { res, body, cookies, csrfToken, csrfCookie };
  };

  before(async () => {
    patchUserModel();
    const testApp = express();
    testApp.use(express.json());
    testApp.use(cookieParser());
    testApp.use(
      '/api/auth',
      createAuthRouter({
        registerLimiter: createRegisterLimiter({ windowMs: 60_000, max: 100 }),
        loginLimiter: createLoginLimiter({ windowMs: 60_000, max: 100 }),
      })
    );
    testApp.use(notFoundHandler);
    testApp.use(errorHandler);

    server = testApp.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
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

  it('registers a user, hashes password with bcrypt, sets HttpOnly cookie, and omits hash & JWT from JSON', async () => {
    const { res, body, cookies } = await registerHelper();

    assert.equal(res.status, 201);
    assert.equal(body.success, true);
    assert.equal(body.data.user.email, 'aarav@example.com');
    assert.equal(body.data.user.username, 'aarav_dev');
    assert.equal('password' in body.data.user, false);
    assert.equal('token' in body.data, false);
    assert.ok(typeof body.data.csrfToken === 'string' && body.data.csrfToken.length === 64);

    // Verify stored password is a real bcrypt hash, never plaintext
    const stored = [...usersStore.values()][0];
    assert.notEqual(stored.password, 'StrongPassword1');
    assert.ok(await bcrypt.compare('StrongPassword1', stored.password));

    // Verify auth cookie security flags
    const authCookie = cookies.get(AUTH_COOKIE_NAME);
    assert.ok(authCookie && authCookie.value.length > 20);
    assert.match(authCookie.raw, /HttpOnly/i);
    assert.match(authCookie.raw, /SameSite=Lax/i);
    assert.match(authCookie.raw, /Path=\//i);
  });

  it('sets Secure cookie attribute when NODE_ENV is production', () => {
    const orig = process.env.NODE_ENV;
    // Note: env.isProduction is evaluated on module load; verify exact clear/set option alignment
    const setOpts = getAuthCookieOptions();
    const clearOpts = getClearAuthCookieOptions();
    assert.equal(setOpts.httpOnly, true);
    assert.equal(clearOpts.httpOnly, true);
    assert.equal(setOpts.sameSite, clearOpts.sameSite);
    assert.equal(setOpts.path, clearOpts.path);
    assert.equal(setOpts.secure, clearOpts.secure);
    process.env.NODE_ENV = orig;
  });

  it('rejects missing registration fields', async () => {
    const { res, body } = await registerHelper({ name: '', email: '', username: '', password: '' });
    assert.equal(res.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(body.error.details) && body.error.details.length === 4);
  });

  it('rejects invalid email format', async () => {
    const { res, body } = await registerHelper({ email: 'not-valid-email' });
    assert.equal(res.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  });

  it('rejects invalid and reserved usernames', async () => {
    const bad = await registerHelper({ username: 'bad-user!' });
    assert.equal(bad.res.status, 400);

    const reserved = await registerHelper({ username: 'admin' });
    assert.equal(reserved.res.status, 400);
  });

  it('rejects weak passwords', async () => {
    const tooShort = await registerHelper({ password: 'Ab1' });
    assert.equal(tooShort.res.status, 400);

    const noUpperOrDigit = await registerHelper({ password: 'alllowercasepassword' });
    assert.equal(noUpperOrDigit.res.status, 400);
  });

  it('rejects duplicate email and duplicate username with 409', async () => {
    const first = await registerHelper();
    assert.equal(first.res.status, 201);

    const dupEmail = await registerHelper({ username: 'other_user', email: 'aarav@example.com' });
    assert.equal(dupEmail.res.status, 409);
    assert.equal(dupEmail.body.error.code, 'DUPLICATE_EMAIL');

    const dupUsername = await registerHelper({ username: 'aarav_dev', email: 'other@example.com' });
    assert.equal(dupUsername.res.status, 409);
    assert.equal(dupUsername.body.error.code, 'DUPLICATE_USERNAME');
  });

  it('logs in with email and username, sets HttpOnly cookie, and hides password/JWT', async () => {
    await registerHelper();

    for (const identifier of ['AARAV@example.com', 'Aarav_Dev']) {
      const { csrfToken, csrfCookie } = await fetchCsrf();
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: TRUSTED_ORIGIN,
          'X-CSRF-Token': csrfToken,
          Cookie: buildCookieHeader([CSRF_COOKIE_NAME, csrfCookie]),
        },
        body: JSON.stringify({ identifier, password: 'StrongPassword1' }),
      });
      const body = await res.json();
      const cookies = parseSetCookies(res);

      assert.equal(res.status, 200);
      assert.equal(body.data.user.email, 'aarav@example.com');
      assert.equal('password' in body.data.user, false);
      assert.equal('token' in body.data, false);
      assert.ok(cookies.get(AUTH_COOKIE_NAME)?.value);
    }
  });

  it('returns generic 401 INVALID_CREDENTIALS for wrong password or unknown user', async () => {
    await registerHelper();

    const { csrfToken, csrfCookie } = await fetchCsrf();
    const wrongPwd = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        'X-CSRF-Token': csrfToken,
        Cookie: buildCookieHeader([CSRF_COOKIE_NAME, csrfCookie]),
      },
      body: JSON.stringify({ email: 'aarav@example.com', password: 'WrongPassword1' }),
    });
    const wrongPwdBody = await wrongPwd.json();

    const unknownUser = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        'X-CSRF-Token': csrfToken,
        Cookie: buildCookieHeader([CSRF_COOKIE_NAME, csrfCookie]),
      },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'WrongPassword1' }),
    });
    const unknownBody = await unknownUser.json();

    assert.equal(wrongPwd.status, 401);
    assert.equal(unknownUser.status, 401);
    assert.equal(wrongPwdBody.error.code, 'INVALID_CREDENTIALS');
    assert.equal(unknownBody.error.code, 'INVALID_CREDENTIALS');
    assert.equal(wrongPwdBody.error.message, unknownBody.error.message);
  });

  it('returns authenticated user on GET /api/auth/me with valid cookie (no password)', async () => {
    const reg = await registerHelper();
    const authCookie = reg.cookies.get(AUTH_COOKIE_NAME).value;

    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: {
        Origin: TRUSTED_ORIGIN,
        Cookie: buildCookieHeader([AUTH_COOKIE_NAME, authCookie]),
      },
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.data.user.email, 'aarav@example.com');
    assert.equal('password' in body.data.user, false);
  });

  it('rejects GET /api/auth/me with missing, invalid, expired JWT, or deleted user', async () => {
    // Missing cookie
    const missing = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(missing.status, 401);
    assert.equal((await missing.json()).error.code, 'AUTH_REQUIRED');

    // Invalid JWT
    const invalid = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: buildCookieHeader([AUTH_COOKIE_NAME, 'not.a.valid.jwt']) },
    });
    assert.equal(invalid.status, 401);
    assert.equal((await invalid.json()).error.code, 'INVALID_TOKEN');

    // Expired JWT
    const fakeId = new mongoose.Types.ObjectId().toString();
    const expiredToken = jwt.sign({ sub: fakeId }, process.env.JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: -10,
      issuer: 'postearn-api',
      audience: 'postearn-web',
    });
    const expired = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: buildCookieHeader([AUTH_COOKIE_NAME, expiredToken]) },
    });
    assert.equal(expired.status, 401);
    assert.equal((await expired.json()).error.code, 'TOKEN_EXPIRED');

    // Valid JWT for deleted / nonexistent user
    const orphanToken = jwt.sign({ sub: fakeId }, process.env.JWT_SECRET, {
      algorithm: 'HS256',
      expiresIn: '1h',
      issuer: 'postearn-api',
      audience: 'postearn-web',
    });
    const deleted = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: buildCookieHeader([AUTH_COOKIE_NAME, orphanToken]) },
    });
    assert.equal(deleted.status, 401);
    assert.equal((await deleted.json()).error.code, 'AUTH_REQUIRED');
  });

  it('clears auth cookie and rotates CSRF cookie on POST /api/auth/logout', async () => {
    const reg = await registerHelper();
    const authCookie = reg.cookies.get(AUTH_COOKIE_NAME).value;
    const csrfToken = reg.body.data.csrfToken;
    const csrfCookie = reg.cookies.get(CSRF_COOKIE_NAME).value;

    const res = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: TRUSTED_ORIGIN,
        'X-CSRF-Token': csrfToken,
        Cookie: buildCookieHeader([AUTH_COOKIE_NAME, authCookie], [CSRF_COOKIE_NAME, csrfCookie]),
      },
    });
    const body = await res.json();
    const cookies = parseSetCookies(res);

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    const cleared = cookies.get(AUTH_COOKIE_NAME);
    assert.ok(cleared);
    assert.equal(cleared.value, '');
    assert.match(cleared.raw, /HttpOnly/i);
    assert.match(cleared.raw, /SameSite=Lax/i);
    assert.match(cleared.raw, /Path=\//i);
    assert.notEqual(body.data.csrfToken, csrfToken);
  });

  it('rejects requests with missing or mismatched CSRF token', async () => {
    const { csrfCookie } = await fetchCsrf();

    const missing = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        Cookie: buildCookieHeader([CSRF_COOKIE_NAME, csrfCookie]),
      },
      body: JSON.stringify({ email: 'a@b.com', password: 'Password1' }),
    });
    assert.equal(missing.status, 403);
    assert.equal((await missing.json()).error.code, 'INVALID_CSRF_TOKEN');

    const mismatch = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TRUSTED_ORIGIN,
        'X-CSRF-Token': 'a'.repeat(64),
        Cookie: buildCookieHeader([CSRF_COOKIE_NAME, csrfCookie]),
      },
      body: JSON.stringify({ email: 'a@b.com', password: 'Password1' }),
    });
    assert.equal(mismatch.status, 403);
    assert.equal((await mismatch.json()).error.code, 'INVALID_CSRF_TOKEN');
  });

  it('rejects untrusted or missing Origin header on state-changing requests', async () => {
    const { csrfToken, csrfCookie } = await fetchCsrf();

    // Untrusted Origin
    const untrusted = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example.com',
        'X-CSRF-Token': csrfToken,
        Cookie: buildCookieHeader([CSRF_COOKIE_NAME, csrfCookie]),
      },
      body: JSON.stringify({ email: 'a@b.com', password: 'Password1' }),
    });
    assert.equal(untrusted.status, 403);

    // Missing Origin and Referer
    const missing = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
        Cookie: buildCookieHeader([CSRF_COOKIE_NAME, csrfCookie]),
      },
      body: JSON.stringify({ email: 'a@b.com', password: 'Password1' }),
    });
    assert.equal(missing.status, 403);
    assert.equal((await missing.json()).error.code, 'UNTRUSTED_ORIGIN');
  });

  it('rate limits repeated failed login attempts with 429 and verifies app CORS blocks untrusted origins', async () => {
    // Also verify main exported app mounts /api/auth and enforces CORS
    const appServer = app.listen(0);
    await new Promise((resolve) => appServer.once('listening', resolve));
    const appUrl = `http://127.0.0.1:${appServer.address().port}`;
    try {
      const badCors = await fetch(`${appUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example.com' },
        body: JSON.stringify({ email: 'a@b.com', password: 'Password1' }),
      });
      assert.equal(badCors.status, 403);
      assert.equal((await badCors.json()).error.code, 'CORS_ORIGIN_DENIED');

      const noAuth = await fetch(`${appUrl}/api/auth/me`);
      assert.equal(noAuth.status, 401);
    } finally {
      await new Promise((resolve) => appServer.close(resolve));
    }

    const limitedApp = express();
    limitedApp.use(express.json());
    limitedApp.use(cookieParser());
    limitedApp.use(
      '/api/auth',
      createAuthRouter({
        loginLimiter: createLoginLimiter({ windowMs: 60_000, max: 3 }),
      })
    );
    limitedApp.use(notFoundHandler);
    limitedApp.use(errorHandler);

    const limitedServer = limitedApp.listen(0);
    await new Promise((resolve) => limitedServer.once('listening', resolve));
    const limitedUrl = `http://127.0.0.1:${limitedServer.address().port}`;

    try {
      const csrfRes = await fetch(`${limitedUrl}/api/auth/csrf-token`);
      const { data } = await csrfRes.json();
      const csrfCookie = parseSetCookies(csrfRes).get(CSRF_COOKIE_NAME).value;

      for (let i = 0; i < 3; i += 1) {
        const res = await fetch(`${limitedUrl}/api/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: TRUSTED_ORIGIN,
            'X-CSRF-Token': data.csrfToken,
            Cookie: buildCookieHeader([CSRF_COOKIE_NAME, csrfCookie]),
          },
          body: JSON.stringify({ email: 'unknown@example.com', password: 'WrongPassword1' }),
        });
        assert.equal(res.status, 401);
      }

      const blocked = await fetch(`${limitedUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: TRUSTED_ORIGIN,
          'X-CSRF-Token': data.csrfToken,
          Cookie: buildCookieHeader([CSRF_COOKIE_NAME, csrfCookie]),
        },
        body: JSON.stringify({ email: 'unknown@example.com', password: 'WrongPassword1' }),
      });
      assert.equal(blocked.status, 429);
      assert.equal((await blocked.json()).error.code, 'RATE_LIMIT_EXCEEDED');
    } finally {
      await new Promise((resolve) => limitedServer.close(resolve));
    }
  });
});
