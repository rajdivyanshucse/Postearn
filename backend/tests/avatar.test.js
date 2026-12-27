import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-only-jwt-secret-key-that-is-at-least-32-chars-long!';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

const { default: User } = await import('../src/models/User.js');
await import('../src/models/Post.js');
const { default: authRoutes } = await import('../src/routes/authRoutes.js');
const {
  deleteAvatarHandler,
  uploadAvatarHandler,
} = await import('../src/controllers/profileController.js');
const { requireAuth } = await import('../src/middleware/authMiddleware.js');
const { validateOrigin, verifyCsrfToken } = await import('../src/middleware/csrfMiddleware.js');
const { handleAvatarUpload } = await import('../src/middleware/uploadMiddleware.js');
const { errorHandler, notFoundHandler } = await import('../src/middleware/errorHandler.js');
const { signAuthToken } = await import('../src/utils/tokenUtils.js');
const { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME } = await import('../src/utils/cookieUtils.js');
const { default: AppError } = await import('../src/utils/appError.js');

const TRUSTED_ORIGIN = 'http://localhost:5173';
const UNTRUSTED_ORIGIN = 'https://evil.example';

// Minimal valid magic-byte buffers for JPEG, PNG, and WebP
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const VALID_WEBP = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x10, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
]);

const usersStore = new Map();
const origFindById = User.findById.bind(User);
const origFindByIdAndUpdate = User.findByIdAndUpdate.bind(User);

let simulateDbUpdateFailure = false;
let uploadMock = async () => ({
  url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/new-avatar.png',
  publicId: 'postearn/profiles/new-avatar',
});
let deleteMock = async () => ({ ok: true });

const makeFakeQuery = (resultOrFn) => ({
  select() {
    return this;
  },
  lean() {
    return Promise.resolve().then(() =>
      typeof resultOrFn === 'function' ? resultOrFn() : resultOrFn
    );
  },
  then(resolve, reject) {
    return Promise.resolve()
      .then(() => (typeof resultOrFn === 'function' ? resultOrFn() : resultOrFn))
      .then(resolve, reject);
  },
});

const createStoredUser = ({ name, username, email, profileImage = { url: '', publicId: '' } }) => {
  const doc = new User({
    name,
    username,
    email,
    password: 'HashedPlaceholderPassword123',
    bio: '',
    followers: [],
    following: [],
    profileImage,
  });
  doc.createdAt = new Date('2026-12-01T10:00:00.000Z');
  doc.updatedAt = new Date('2026-12-01T10:00:00.000Z');
  usersStore.set(doc._id.toString(), doc);
  return doc;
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

describe('Backend Profile Picture Upload & Management (Phase 22 — Unit & Isolated HTTP Tests)', () => {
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

  const uploadAvatarRequest = async ({
    file = null,
    fileName = 'avatar.png',
    mimeType = 'image/png',
    extraFields = {},
    auth = true,
    includeCsrf = true,
    origin = TRUSTED_ORIGIN,
    token = aaravToken,
  } = {}) => {
    const { csrfToken, csrfCookie } = await fetchCsrf();
    const headers = {};
    if (origin) headers.Origin = origin;

    const cookies = [];
    if (auth) cookies.push(`${AUTH_COOKIE_NAME}=${token}`);
    if (includeCsrf) {
      headers['X-CSRF-Token'] = csrfToken;
      cookies.push(`${CSRF_COOKIE_NAME}=${csrfCookie}`);
    }
    if (cookies.length) headers.Cookie = cookies.join('; ');

    const formData = new FormData();
    if (file) {
      formData.append('avatar', new Blob([file], { type: mimeType }), fileName);
    }
    for (const [k, v] of Object.entries(extraFields)) {
      formData.append(k, String(v));
    }

    const res = await fetch(`${baseUrl}/api/profiles/me/avatar`, {
      method: 'POST',
      headers,
      body: formData,
    });
    return { res, body: await res.json() };
  };

  const deleteAvatarRequest = async ({
    auth = true,
    includeCsrf = true,
    origin = TRUSTED_ORIGIN,
    body = undefined,
    token = aaravToken,
  } = {}) => {
    const { csrfToken, csrfCookie } = await fetchCsrf();
    const headers = {};
    if (origin) headers.Origin = origin;

    const cookies = [];
    if (auth) cookies.push(`${AUTH_COOKIE_NAME}=${token}`);
    if (includeCsrf) {
      headers['X-CSRF-Token'] = csrfToken;
      cookies.push(`${CSRF_COOKIE_NAME}=${csrfCookie}`);
    }
    if (cookies.length) headers.Cookie = cookies.join('; ');
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await fetch(`${baseUrl}/api/profiles/me/avatar`, {
      method: 'DELETE',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { res, body: await res.json() };
  };

  before(async () => {
    User.findById = (id) => makeFakeQuery(() => usersStore.get(String(id)) || null);
    User.findByIdAndUpdate = (id, update) =>
      makeFakeQuery(() => {
        if (simulateDbUpdateFailure) {
          throw new Error('Simulated MongoDB avatar update failure');
        }
        const existing = usersStore.get(String(id));
        if (!existing) return null;
        if (update?.$set?.profileImage) {
          existing.profileImage = { ...update.$set.profileImage };
          existing.updatedAt = new Date();
        }
        return existing;
      });

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/auth', authRoutes);

    const deps = {
      uploadProfileImage: (buffer) => uploadMock(buffer),
      deleteCloudinaryAsset: (publicId) => deleteMock(publicId),
    };

    app.post(
      '/api/profiles/me/avatar',
      validateOrigin,
      verifyCsrfToken,
      requireAuth,
      handleAvatarUpload,
      uploadAvatarHandler(deps)
    );
    app.delete(
      '/api/profiles/me/avatar',
      validateOrigin,
      verifyCsrfToken,
      requireAuth,
      deleteAvatarHandler(deps)
    );

    app.use(notFoundHandler);
    app.use(errorHandler);

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    simulateDbUpdateFailure = false;
    uploadMock = async () => ({
      url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/new-avatar.png',
      publicId: 'postearn/profiles/new-avatar',
    });
    deleteMock = async () => ({ ok: true });

    aarav = createStoredUser({
      name: 'Aarav Sharma',
      username: 'aarav_sharma',
      email: 'aarav@example.com',
      profileImage: { url: '', publicId: '' },
    });
    priya = createStoredUser({
      name: 'Priya Verma',
      username: 'priya_v',
      email: 'priya@example.com',
      profileImage: {
        url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/priya.jpg',
        publicId: 'postearn/profiles/priya',
      },
    });
    aaravToken = signAuthToken(aarav._id);
  });

  after(async () => {
    User.findById = origFindById;
    User.findByIdAndUpdate = origFindByIdAndUpdate;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('keeps strictly two Mongoose models (User and Post)', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Post', 'User']);
  });

  it('uploads JPEG, PNG, and WebP avatars and returns sanitized user without publicId or password', async () => {
    for (const sample of [
      { buf: VALID_JPEG, name: 'photo.jpg', mime: 'image/jpeg' },
      { buf: VALID_PNG, name: 'photo.png', mime: 'image/png' },
      { buf: VALID_WEBP, name: 'photo.webp', mime: 'image/webp' },
    ]) {
      aarav.profileImage = { url: '', publicId: '' };
      uploadMock = async () => ({
        url: `https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/${sample.name}`,
        publicId: `postearn/profiles/${sample.name}`,
      });

      const { res, body } = await uploadAvatarRequest({
        file: sample.buf,
        fileName: sample.name,
        mimeType: sample.mime,
      });

      assert.equal(res.status, 200);
      assert.equal(body.success, true);
      assert.equal(
        body.data.user.profileImage.url,
        `https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/${sample.name}`
      );
      assert.equal('publicId' in body.data.user.profileImage, false);
      assert.equal('password' in body.data.user, false);
      assert.equal('followers' in body.data.user, false);
    }
  });

  it('replaces an existing avatar: uploads new, saves DB first, then deletes previous Cloudinary asset', async () => {
    aarav.profileImage = {
      url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/old.png',
      publicId: 'postearn/profiles/old',
    };

    const callOrder = [];
    uploadMock = async () => {
      callOrder.push('upload');
      return {
        url: 'https://res.cloudinary.com/demo/image/upload/v2/postearn/profiles/fresh.png',
        publicId: 'postearn/profiles/fresh',
      };
    };
    deleteMock = async (publicId) => {
      callOrder.push(`delete:${publicId}`);
      // Verify DB was already updated before old asset deletion ran
      assert.equal(aarav.profileImage.publicId, 'postearn/profiles/fresh');
      return { ok: true };
    };

    const { res, body } = await uploadAvatarRequest({ file: VALID_PNG });

    assert.equal(res.status, 200);
    assert.deepEqual(callOrder, ['upload', 'delete:postearn/profiles/old']);
    assert.equal(
      body.data.user.profileImage.url,
      'https://res.cloudinary.com/demo/image/upload/v2/postearn/profiles/fresh.png'
    );
    assert.equal(Boolean(body.data.mediaCleanupPending), false);
  });

  it('removes avatar: clears DB first, then deletes stored Cloudinary asset', async () => {
    aarav.profileImage = {
      url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/old.png',
      publicId: 'postearn/profiles/old',
    };

    const deleted = [];
    deleteMock = async (publicId) => {
      assert.equal(aarav.profileImage.url, '');
      deleted.push(publicId);
      return { ok: true };
    };

    const { res, body } = await deleteAvatarRequest();

    assert.equal(res.status, 200);
    assert.equal(body.data.user.profileImage.url, '');
    assert.equal('publicId' in body.data.user.profileImage, false);
    assert.deepEqual(deleted, ['postearn/profiles/old']);
  });

  it('rejects missing file, non-multipart request, unsupported format, invalid magic bytes, and >5 MB file', async () => {
    const missingFile = await uploadAvatarRequest({ file: null });
    assert.equal(missingFile.res.status, 400);
    assert.equal(missingFile.body.error.code, 'AVATAR_REQUIRED');

    const { csrfToken, csrfCookie } = await fetchCsrf();
    const jsonReq = await fetch(`${baseUrl}/api/profiles/me/avatar`, {
      method: 'POST',
      headers: {
        Origin: TRUSTED_ORIGIN,
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
        Cookie: `${AUTH_COOKIE_NAME}=${aaravToken}; ${CSRF_COOKIE_NAME}=${csrfCookie}`,
      },
      body: JSON.stringify({ url: 'https://evil.example/a.png' }),
    });
    assert.equal(jsonReq.status, 400);
    assert.equal((await jsonReq.json()).error.code, 'AVATAR_REQUIRED');

    const svg = await uploadAvatarRequest({
      file: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      fileName: 'evil.svg',
      mimeType: 'image/svg+xml',
    });
    assert.equal(svg.res.status, 415);
    assert.equal(svg.body.error.code, 'UNSUPPORTED_IMAGE_TYPE');

    const fakePng = await uploadAvatarRequest({
      file: Buffer.from('NOT A REAL PNG FILE AT ALL'),
      fileName: 'fake.png',
      mimeType: 'image/png',
    });
    assert.equal(fakePng.res.status, 415);
    assert.equal(fakePng.body.error.code, 'INVALID_IMAGE_SIGNATURE');

    const oversized = await uploadAvatarRequest({
      file: Buffer.alloc(5 * 1024 * 1024 + 10, 0xff),
      fileName: 'huge.jpg',
      mimeType: 'image/jpeg',
    });
    assert.equal(oversized.res.status, 413);
    assert.equal(oversized.body.error.code, 'IMAGE_TOO_LARGE');
  });

  it('enforces authentication, CSRF protection, and trusted Origin on upload and delete', async () => {
    const unauthUpload = await uploadAvatarRequest({ file: VALID_PNG, auth: false });
    assert.equal(unauthUpload.res.status, 401);

    const unauthDelete = await deleteAvatarRequest({ auth: false });
    assert.equal(unauthDelete.res.status, 401);

    const noCsrfUpload = await uploadAvatarRequest({ file: VALID_PNG, includeCsrf: false });
    assert.equal(noCsrfUpload.res.status, 403);
    assert.equal(noCsrfUpload.body.error.code, 'INVALID_CSRF_TOKEN');

    const noCsrfDelete = await deleteAvatarRequest({ includeCsrf: false });
    assert.equal(noCsrfDelete.res.status, 403);
    assert.equal(noCsrfDelete.body.error.code, 'INVALID_CSRF_TOKEN');

    const badOriginUpload = await uploadAvatarRequest({ file: VALID_PNG, origin: UNTRUSTED_ORIGIN });
    assert.equal(badOriginUpload.res.status, 403);

    const badOriginDelete = await deleteAvatarRequest({ origin: UNTRUSTED_ORIGIN });
    assert.equal(badOriginDelete.res.status, 403);
  });

  it('leaves DB unchanged when Cloudinary upload fails', async () => {
    aarav.profileImage = {
      url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/keep.png',
      publicId: 'postearn/profiles/keep',
    };
    uploadMock = async () => {
      throw new AppError('Failed to upload image. Please try again.', 502, 'CLOUDINARY_UPLOAD_FAILED');
    };

    const { res, body } = await uploadAvatarRequest({ file: VALID_PNG });

    assert.equal(res.status, 502);
    assert.equal(body.error.code, 'CLOUDINARY_UPLOAD_FAILED');
    assert.equal(aarav.profileImage.publicId, 'postearn/profiles/keep');
  });

  it('cleans up newly uploaded image if MongoDB update fails after upload', async () => {
    aarav.profileImage = {
      url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/keep.png',
      publicId: 'postearn/profiles/keep',
    };
    simulateDbUpdateFailure = true;

    const deleted = [];
    deleteMock = async (publicId) => {
      deleted.push(publicId);
      return { ok: true };
    };

    const { res } = await uploadAvatarRequest({ file: VALID_PNG });

    assert.equal(res.status, 500);
    assert.deepEqual(deleted, ['postearn/profiles/new-avatar']);
    assert.equal(aarav.profileImage.publicId, 'postearn/profiles/keep');
  });

  it('preserves replacement and sets mediaCleanupPending when old-image cleanup fails', async () => {
    aarav.profileImage = {
      url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/old.png',
      publicId: 'postearn/profiles/old',
    };
    deleteMock = async () => ({ ok: false });

    const { res, body } = await uploadAvatarRequest({ file: VALID_PNG });

    assert.equal(res.status, 200);
    assert.equal(
      body.data.user.profileImage.url,
      'https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/new-avatar.png'
    );
    assert.equal(body.data.mediaCleanupPending, true);
    assert.equal('publicId' in body.data.user.profileImage, false);
  });

  it('keeps avatar removed in DB when Cloudinary cleanup fails during deletion', async () => {
    aarav.profileImage = {
      url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/profiles/old.png',
      publicId: 'postearn/profiles/old',
    };
    deleteMock = async () => {
      throw new Error('Cloudinary temporary outage');
    };

    const { res, body } = await deleteAvatarRequest();

    assert.equal(res.status, 200);
    assert.equal(body.data.user.profileImage.url, '');
    assert.equal(aarav.profileImage.url, '');
    assert.equal(body.data.mediaCleanupPending, true);
  });

  it('never allows modifying or deleting another user avatar via injected body fields', async () => {
    const deleted = [];
    deleteMock = async (publicId) => {
      deleted.push(publicId);
      return { ok: true };
    };

    const { res: upRes } = await uploadAvatarRequest({
      file: VALID_PNG,
      extraFields: {
        userId: priya._id.toString(),
        publicId: priya.profileImage.publicId,
        url: 'https://evil.example/hijack.png',
      },
    });
    assert.equal(upRes.status, 200);
    assert.equal(priya.profileImage.publicId, 'postearn/profiles/priya');
    assert.equal(aarav.profileImage.publicId, 'postearn/profiles/new-avatar');
    assert.deepEqual(deleted, []);

    await deleteAvatarRequest({
      body: {
        userId: priya._id.toString(),
        publicId: priya.profileImage.publicId,
      },
    });
    assert.equal(priya.profileImage.publicId, 'postearn/profiles/priya');
    assert.equal(aarav.profileImage.url, '');
    assert.deepEqual(deleted, ['postearn/profiles/new-avatar']);
  });
});
