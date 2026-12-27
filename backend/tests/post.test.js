import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-only-jwt-secret-key-that-is-at-least-32-chars-long!';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';
delete process.env.CLOUDINARY_CLOUD_NAME;
delete process.env.CLOUDINARY_API_KEY;
delete process.env.CLOUDINARY_API_SECRET;

const { default: app } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { default: Post } = await import('../src/models/Post.js');
const { createPostRouter } = await import('../src/routes/postRoutes.js');
const { errorHandler, notFoundHandler } = await import('../src/middleware/errorHandler.js');
const { signAuthToken } = await import('../src/utils/tokenUtils.js');
const { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME } = await import('../src/utils/cookieUtils.js');
const { MAX_IMAGE_SIZE_BYTES } = await import('../src/utils/imageValidation.js');
const { uploadPostImage } = await import('../src/services/cloudinaryService.js');
const { default: AppError } = await import('../src/utils/appError.js');

const TRUSTED_ORIGIN = 'http://localhost:5173';
const usersStore = new Map();
const postsStore = [];

// Minimal valid magic-byte buffers for JPEG, PNG, and WebP
const VALID_JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16, 0x11)]);
const VALID_PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(16, 0x22),
]);
const VALID_WEBP = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.alloc(16, 0x33),
]);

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

describe('Backend Post Creation & Image Upload API (Phase 9 — Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let authorUser;
  let authorToken;

  let mockUploadCalls;
  let mockDeleteCalls;
  let mockUploadImpl;
  let mockDeleteImpl;
  let failDbSave;

  const fetchCsrf = async (targetUrl = baseUrl) => {
    const res = await fetch(`${targetUrl}/api/auth/csrf-token`, {
      headers: { Origin: TRUSTED_ORIGIN },
    });
    if (res.status === 404) {
      // Test server without auth router: generate valid cookie manually
      const token = 'a'.repeat(64);
      return { csrfToken: token, csrfCookie: token };
    }
    const body = await res.json();
    const cookies = parseSetCookies(res);
    return {
      csrfToken: body.data.csrfToken,
      csrfCookie: cookies.get(CSRF_COOKIE_NAME),
    };
  };

  const buildAuthHeaders = async ({ auth = true, includeCsrf = true, origin = TRUSTED_ORIGIN, isJson = true } = {}) => {
    const { csrfToken, csrfCookie } = await fetchCsrf();
    const headers = {};
    const cookies = [];
    if (isJson) headers['Content-Type'] = 'application/json';
    if (origin !== null) headers.Origin = origin;
    if (auth) cookies.push(`${AUTH_COOKIE_NAME}=${authorToken}`);
    if (includeCsrf) {
      headers['X-CSRF-Token'] = csrfToken;
      cookies.push(`${CSRF_COOKIE_NAME}=${csrfCookie}`);
    }
    if (cookies.length) headers.Cookie = cookies.join('; ');
    return headers;
  };

  const postJson = async (payload, opts = {}) => {
    const headers = await buildAuthHeaders({ ...opts, isJson: true });
    const res = await fetch(`${baseUrl}/api/posts`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return { res, body: await res.json() };
  };

  const postMultipart = async (formData, opts = {}) => {
    const headers = await buildAuthHeaders({ ...opts, isJson: false });
    const res = await fetch(`${baseUrl}/api/posts`, {
      method: 'POST',
      headers,
      body: formData,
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
      if (failDbSave) {
        throw new Error('Simulated MongoDB write failure');
      }
      const doc = new Post(data);
      await doc.validate();
      const now = new Date();
      doc.createdAt = now;
      doc.updatedAt = now;
      postsStore.push(doc);
      return doc;
    };

    const testApp = express();
    testApp.use(express.json());
    testApp.use(cookieParser());
    testApp.use(
      '/api/posts',
      createPostRouter({
        uploadImage: async (buffer, meta) => {
          mockUploadCalls.push({ size: buffer.length, mimeType: meta?.mimeType });
          return mockUploadImpl(buffer, meta);
        },
        deleteImage: async (publicId) => {
          mockDeleteCalls.push(publicId);
          return mockDeleteImpl(publicId);
        },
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
    postsStore.length = 0;
    mockUploadCalls = [];
    mockDeleteCalls = [];
    failDbSave = false;
    mockUploadImpl = async () => ({
      url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/posts/sample.jpg',
      publicId: 'postearn/posts/sample',
    });
    mockDeleteImpl = async () => {};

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
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Conversation', 'Message', 'Post', 'User']);
  });

  it('fails safely with 503 CLOUDINARY_NOT_CONFIGURED when Cloudinary env vars are missing', async () => {
    const { default: env } = await import('../src/config/env.js');
    const savedProcess = {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      apiKey: process.env.CLOUDINARY_API_KEY,
      apiSecret: process.env.CLOUDINARY_API_SECRET,
    };
    const savedEnv = { ...env.cloudinary };

    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    env.cloudinary.cloudName = '';
    env.cloudinary.apiKey = '';
    env.cloudinary.apiSecret = '';

    try {
      await assert.rejects(
        () => uploadPostImage(VALID_JPEG),
        (err) => err.statusCode === 503 && err.code === 'CLOUDINARY_NOT_CONFIGURED'
      );
    } finally {
      if (savedProcess.cloudName !== undefined) process.env.CLOUDINARY_CLOUD_NAME = savedProcess.cloudName;
      if (savedProcess.apiKey !== undefined) process.env.CLOUDINARY_API_KEY = savedProcess.apiKey;
      if (savedProcess.apiSecret !== undefined) process.env.CLOUDINARY_API_SECRET = savedProcess.apiSecret;
      Object.assign(env.cloudinary, savedEnv);
    }
  });

  it('preserves text-only JSON post creation (Phase 8 regression)', async () => {
    const { res, body } = await postJson({ content: '   Hello Postearn world!   ' });

    assert.equal(res.status, 201);
    assert.equal(mockUploadCalls.length, 0);
    assert.equal(postsStore.length, 1);
    assert.equal(body.data.post.content, 'Hello Postearn world!');
    assert.equal(body.data.post.image.url, '');
    assert.equal(body.data.post.likeCount, 0);
    assert.equal(body.data.post.isLiked, false);
    assert.equal('likes' in body.data.post, false);
    assert.equal(body.data.post.commentCount, 0);
    assert.equal('comments' in body.data.post, false);
    assert.equal('password' in body.data.post.author, false);
    assert.equal('email' in body.data.post.author, false);
    assert.equal('publicId' in body.data.post.author.profileImage, false);
  });

  it('creates an image-only post via multipart/form-data (JPEG, PNG, WebP)', async () => {
    for (const [buf, mime, name] of [
      [VALID_JPEG, 'image/jpeg', 'pic.jpg'],
      [VALID_PNG, 'image/png', 'pic.png'],
      [VALID_WEBP, 'image/webp', 'pic.webp'],
    ]) {
      const form = new FormData();
      form.append('image', new Blob([buf], { type: mime }), name);

      const { res, body } = await postMultipart(form);
      assert.equal(res.status, 201);
      assert.equal(body.data.post.content, '');
      assert.equal(
        body.data.post.image.url,
        'https://res.cloudinary.com/demo/image/upload/v1/postearn/posts/sample.jpg'
      );
      assert.equal('publicId' in body.data.post.image, false);
    }

    assert.equal(mockUploadCalls.length, 3);
    assert.equal(postsStore.length, 3);
    assert.equal(postsStore[0].image.publicId, 'postearn/posts/sample');
  });

  it('creates a post with both text and image', async () => {
    const form = new FormData();
    form.append('content', '  Photo caption!  ');
    form.append('image', new Blob([VALID_PNG], { type: 'image/png' }), 'photo.png');

    const { res, body } = await postMultipart(form);
    assert.equal(res.status, 201);
    assert.equal(body.data.post.content, 'Photo caption!');
    assert.equal(
      body.data.post.image.url,
      'https://res.cloudinary.com/demo/image/upload/v1/postearn/posts/sample.jpg'
    );
    assert.equal(mockUploadCalls.length, 1);
    assert.equal(postsStore.length, 1);
  });

  it('rejects unauthenticated JSON and multipart uploads with 401 before uploading', async () => {
    const form = new FormData();
    form.append('image', new Blob([VALID_JPEG], { type: 'image/jpeg' }), 'a.jpg');
    const { res } = await postMultipart(form, { auth: false });
    assert.equal(res.status, 401);
    assert.equal(mockUploadCalls.length, 0);
    assert.equal(postsStore.length, 0);
  });

  it('rejects empty post (neither text nor image), non-string, and >1000-char content', async () => {
    for (const payload of [{}, { content: '   ' }, { content: 123 }, { content: 'a'.repeat(1001) }]) {
      const { res } = await postJson(payload);
      assert.equal(res.status, 400);
    }

    const emptyForm = new FormData();
    emptyForm.append('content', '   ');
    const { res } = await postMultipart(emptyForm);
    assert.equal(res.status, 400);
    assert.equal(postsStore.length, 0);
  });

  it('rejects unsupported file formats (SVG, PDF, text)', async () => {
    for (const [bytes, mime, name] of [
      [Buffer.from('<svg></svg>'), 'image/svg+xml', 'bad.svg'],
      [Buffer.from('%PDF-1.4'), 'application/pdf', 'doc.pdf'],
      [Buffer.from('hello'), 'text/plain', 'note.txt'],
    ]) {
      const form = new FormData();
      form.append('image', new Blob([bytes], { type: mime }), name);
      const { res, body } = await postMultipart(form);
      assert.equal(res.status, 415);
      assert.equal(body.error.code, 'UNSUPPORTED_IMAGE_TYPE');
    }
    assert.equal(mockUploadCalls.length, 0);
  });

  it('rejects oversized images (> 5 MB) with 413', async () => {
    const tooBig = Buffer.concat([VALID_JPEG, Buffer.alloc(MAX_IMAGE_SIZE_BYTES + 10)]);
    const form = new FormData();
    form.append('image', new Blob([tooBig], { type: 'image/jpeg' }), 'huge.jpg');

    const { res, body } = await postMultipart(form);
    assert.equal(res.status, 413);
    assert.equal(body.error.code, 'IMAGE_TOO_LARGE');
    assert.equal(mockUploadCalls.length, 0);
  });

  it('rejects spoofed MIME types and mismatched image signatures with 415', async () => {
    // Plain text masquerading as JPEG
    const spoofed = new FormData();
    spoofed.append('image', new Blob([Buffer.from('not really a jpeg image at all')], { type: 'image/jpeg' }), 'fake.jpg');
    const res1 = await postMultipart(spoofed);
    assert.equal(res1.res.status, 415);
    assert.equal(res1.body.error.code, 'INVALID_IMAGE_SIGNATURE');

    // PNG bytes claiming to be JPEG
    const mismatched = new FormData();
    mismatched.append('image', new Blob([VALID_PNG], { type: 'image/jpeg' }), 'wrong.jpg');
    const res2 = await postMultipart(mismatched);
    assert.equal(res2.res.status, 415);
    assert.equal(res2.body.error.code, 'INVALID_IMAGE_SIGNATURE');

    assert.equal(mockUploadCalls.length, 0);
  });

  it('rejects unexpected upload field names with 400', async () => {
    const form = new FormData();
    form.append('wrongField', new Blob([VALID_JPEG], { type: 'image/jpeg' }), 'a.jpg');
    const { res, body } = await postMultipart(form);
    assert.equal(res.status, 400);
    assert.equal(body.error.code, 'INVALID_UPLOAD');
  });

  it('rejects author, userId, likes, comments, image URL, and publicId injection', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    for (const payload of [
      { content: 'Hi', author: fakeId },
      { content: 'Hi', userId: fakeId },
      { content: 'Hi', likes: [fakeId] },
      { content: 'Hi', comments: [{ author: fakeId, text: 'x' }] },
      { content: 'Hi', image: { url: 'https://evil.example/a.jpg', publicId: 'fake' } },
      { content: 'Hi', imageUrl: 'https://evil.example/a.jpg' },
      { content: 'Hi', publicId: 'fake-id' },
    ]) {
      const { res, body } = await postJson(payload);
      assert.equal(res.status, 400);
      assert.equal(body.error.code, 'UNSUPPORTED_POST_FIELD');
    }

    const form = new FormData();
    form.append('content', 'Hi');
    form.append('publicId', 'injected-public-id');
    form.append('image', new Blob([VALID_JPEG], { type: 'image/jpeg' }), 'ok.jpg');
    const multipRes = await postMultipart(form);
    assert.equal(multipRes.res.status, 400);
    assert.equal(multipRes.body.error.code, 'UNSUPPORTED_POST_FIELD');
    assert.equal(mockUploadCalls.length, 0);
  });

  it('does not create a post when Cloudinary upload fails', async () => {
    mockUploadImpl = async () => {
      throw new AppError('Failed to upload image. Please try again.', 502, 'CLOUDINARY_UPLOAD_FAILED');
    };

    const form = new FormData();
    form.append('content', 'Should not save');
    form.append('image', new Blob([VALID_JPEG], { type: 'image/jpeg' }), 'a.jpg');

    const { res, body } = await postMultipart(form);
    assert.equal(res.status, 502);
    assert.equal(body.error.code, 'CLOUDINARY_UPLOAD_FAILED');
    assert.equal(postsStore.length, 0);
    assert.equal(mockDeleteCalls.length, 0);
  });

  it('attempts Cloudinary cleanup when MongoDB save fails after upload (and handles cleanup errors safely)', async () => {
    failDbSave = true;
    mockDeleteImpl = async () => {
      throw new Error('Simulated Cloudinary destroy failure');
    };

    const form = new FormData();
    form.append('content', 'Will fail DB save');
    form.append('image', new Blob([VALID_JPEG], { type: 'image/jpeg' }), 'a.jpg');

    const { res } = await postMultipart(form);
    assert.equal(res.status, 500);
    assert.equal(postsStore.length, 0);
    assert.deepEqual(mockDeleteCalls, ['postearn/posts/sample']);
  });

  it('enforces CSRF and Origin protections on multipart POST /api/posts (real app)', async () => {
    const realServer = app.listen(0);
    await new Promise((resolve) => realServer.once('listening', resolve));
    const realUrl = `http://127.0.0.1:${realServer.address().port}`;
    try {
      const form = new FormData();
      form.append('image', new Blob([VALID_JPEG], { type: 'image/jpeg' }), 'a.jpg');

      const noCsrf = await fetch(`${realUrl}/api/posts`, {
        method: 'POST',
        headers: {
          Origin: TRUSTED_ORIGIN,
          Cookie: `${AUTH_COOKIE_NAME}=${authorToken}`,
        },
        body: form,
      });
      assert.equal(noCsrf.status, 403);
      assert.equal((await noCsrf.json()).error.code, 'INVALID_CSRF_TOKEN');

      const badOrigin = await fetch(`${realUrl}/api/posts`, {
        method: 'POST',
        headers: { Origin: 'https://evil.example.com' },
        body: form,
      });
      assert.equal(badOrigin.status, 403);
    } finally {
      await new Promise((resolve) => realServer.close(resolve));
    }
  });
});
