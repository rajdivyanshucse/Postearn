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
const UNTRUSTED_ORIGIN = 'https://evil.example';
const usersStore = new Map();
const postsStore = new Map();

const origUserFindById = User.findById.bind(User);
const origUserPopulate = User.populate.bind(User);
const origPostFindById = Post.findById.bind(Post);
const origPostFindOneAndUpdate = Post.findOneAndUpdate.bind(Post);
const origPostAggregate = Post.aggregate.bind(Post);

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

describe('Backend Nested Comment Replies (Phase 24 — Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let aarav; // post author
  let priya; // comment author
  let rohan; // reply author
  let aaravToken;
  let priyaToken;
  let rohanToken;
  let samplePost;
  let sampleCommentId;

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

  const authedFetch = async (
    path,
    {
      method = 'GET',
      token = rohanToken,
      auth = true,
      includeCsrf = true,
      body = undefined,
      origin = TRUSTED_ORIGIN,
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
    User.findById = (id) => ({
      select() {
        return this;
      },
      then(resolve, reject) {
        return Promise.resolve(usersStore.get(String(id)) || null).then(resolve, reject);
      },
    });

    User.populate = async (docs) => {
      for (const doc of docs) {
        const u = usersStore.get(String(doc.author));
        doc.author = u
          ? { _id: u._id, name: u.name, username: u.username, profileImage: { url: u.profileImage?.url || '' } }
          : null;
      }
      return docs;
    };

    Post.findById = (id) => {
      let sliceOpts = null;
      let shouldPopulateCommentAuthors = false;
      const chain = {
        select(proj) {
          if (proj && typeof proj === 'object' && proj.comments?.$slice) {
            sliceOpts = proj.comments.$slice;
          }
          return this;
        },
        populate(path) {
          if (path === 'comments.author') {
            shouldPopulateCommentAuthors = true;
          }
          return this;
        },
        lean() {
          const post = postsStore.get(String(id));
          if (!post) return Promise.resolve(null);
          let comments = (post.comments || []).map((c) => ({
            ...c,
            replies: Array.isArray(c.replies) ? c.replies.map((r) => ({ ...r })) : c.replies,
          }));
          if (sliceOpts) {
            const [skip, count] = sliceOpts;
            comments = comments.slice(skip, skip + count);
          }
          if (shouldPopulateCommentAuthors) {
            comments = comments.map((c) => {
              const u = usersStore.get(String(c.author));
              return {
                ...c,
                author: u
                  ? { _id: u._id, name: u.name, username: u.username, profileImage: { url: u.profileImage?.url || '' } }
                  : null,
              };
            });
          }
          return Promise.resolve({ ...post, comments });
        },
      };
      return chain;
    };

    Post.findOneAndUpdate = (query, update) => ({
      lean() {
        const post = postsStore.get(String(query._id));
        if (!post) return Promise.resolve(null);

        // Parent comment deletion ($pull on comments)
        if (update?.$pull?.comments && query.comments?.$elemMatch) {
          const { _id: cid, author: aid } = query.comments.$elemMatch;
          const idx = post.comments.findIndex(
            (c) => c._id.toString() === cid.toString() && c.author.toString() === aid.toString()
          );
          if (idx === -1) return Promise.resolve(null);
          post.comments.splice(idx, 1);
          return Promise.resolve({ _id: post._id, comments: post.comments.map((c) => ({ _id: c._id })) });
        }

        // Add reply ($push on comments.$.replies)
        if (update?.$push?.['comments.$.replies']) {
          const cid = query['comments._id'];
          const comment = post.comments.find((c) => c._id.toString() === cid.toString());
          if (!comment) return Promise.resolve(null);
          if (!Array.isArray(comment.replies)) comment.replies = [];
          comment.replies.push(update.$push['comments.$.replies']);
          return Promise.resolve({ _id: post._id, comments: [{ ...comment, replies: [...comment.replies] }] });
        }

        // Delete reply ($pull on comments.$.replies)
        if (update?.$pull?.['comments.$.replies'] && query.comments?.$elemMatch) {
          const { _id: cid, replies: replyFilter } = query.comments.$elemMatch;
          const { _id: rid, author: aid } = replyFilter.$elemMatch;
          const comment = post.comments.find((c) => c._id.toString() === cid.toString());
          if (!comment || !Array.isArray(comment.replies)) return Promise.resolve(null);
          const rIdx = comment.replies.findIndex(
            (r) => r._id.toString() === rid.toString() && r.author.toString() === aid.toString()
          );
          if (rIdx === -1) return Promise.resolve(null);
          comment.replies.splice(rIdx, 1);
          return Promise.resolve({ _id: post._id, comments: [{ ...comment, replies: [...comment.replies] }] });
        }

        return Promise.resolve(null);
      },
    });

    Post.aggregate = (pipeline) => {
      const matchStage = pipeline[0]?.$match || {};
      const post = postsStore.get(String(matchStage._id));
      if (!post) return Promise.resolve([]);

      const filterCond = pipeline[1]?.$project?.matchedComment?.$first?.$filter?.cond;
      const targetCommentId = filterCond?.$eq?.[1];
      const comment = (post.comments || []).find(
        (c) => c._id.toString() === String(targetCommentId)
      );
      if (!comment) {
        return Promise.resolve([{ commentExists: false, replyCount: 0, replies: [] }]);
      }

      const rawReplies = Array.isArray(comment.replies) ? [...comment.replies] : [];
      rawReplies.sort((a, b) => {
        const dt = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        if (dt !== 0) return dt;
        return a._id.toString().localeCompare(b._id.toString());
      });

      const sliceExpr = pipeline[4]?.$project?.replies?.$slice;
      const [, skip, take] = sliceExpr || [null, 0, 6];
      const sliced = rawReplies.slice(skip, skip + take).map((r) => ({ ...r }));

      return Promise.resolve([
        {
          commentExists: true,
          replyCount: rawReplies.length,
          replies: sliced,
        },
      ]);
    };

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    postsStore.clear();

    const mkUser = (name, username, email) => {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        name,
        username,
        email,
        password: 'HashedPlaceholderPassword',
        profileImage: { url: '', publicId: '' },
      };
      usersStore.set(doc._id.toString(), doc);
      return doc;
    };

    aarav = mkUser('Aarav Sharma', 'aarav_sharma', 'aarav@example.com');
    priya = mkUser('Priya Verma', 'priya_v', 'priya@example.com');
    rohan = mkUser('Rohan Mehta', 'rohan_m', 'rohan@example.com');

    aaravToken = signAuthToken(aarav._id);
    priyaToken = signAuthToken(priya._id);
    rohanToken = signAuthToken(rohan._id);

    sampleCommentId = new mongoose.Types.ObjectId();
    samplePost = {
      _id: new mongoose.Types.ObjectId(),
      author: aarav._id,
      content: 'Postearn V2 launch!',
      image: { url: '', publicId: '' },
      likes: [],
      comments: [
        {
          _id: sampleCommentId,
          author: priya._id,
          text: 'Congrats team!',
          createdAt: new Date('2026-12-27T08:00:00.000Z'),
          updatedAt: new Date('2026-12-27T08:00:00.000Z'),
          // Deliberately omit `replies` field to simulate legacy Phase 12 documents
        },
      ],
      createdAt: new Date('2026-12-27T07:00:00.000Z'),
    };
    postsStore.set(samplePost._id.toString(), samplePost);
  });

  after(async () => {
    User.findById = origUserFindById;
    User.populate = origUserPopulate;
    Post.findById = origPostFindById;
    Post.findOneAndUpdate = origPostFindOneAndUpdate;
    Post.aggregate = origPostAggregate;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('keeps strictly two Mongoose models (Post and User) and enforces one-level replySchema', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Conversation', 'Message', 'Post', 'User']);
    const commentPaths = Post.schema.path('comments').schema;
    assert.ok(commentPaths.path('replies'));
    assert.equal(commentPaths.path('replies').schema.path('replies'), undefined);
  });

  it('treats existing comments without a replies field as having zero replies', async () => {
    const commentsRes = await authedFetch(`/api/posts/${samplePost._id}/comments`, {
      token: aaravToken,
    });
    assert.equal(commentsRes.res.status, 200);
    assert.equal(commentsRes.body.data.comments[0].replyCount, 0);
    assert.equal(commentsRes.body.data.comments[0].hasMoreReplies, false);

    const repliesRes = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies?page=1&limit=5`,
      { token: aaravToken }
    );
    assert.equal(repliesRes.res.status, 200);
    assert.equal(repliesRes.body.data.replyCount, 0);
    assert.deepEqual(repliesRes.body.data.replies, []);
    assert.equal(repliesRes.body.data.pagination.hasMore, false);
  });

  it('adds a trimmed reply derived from req.userId and returns safe author fields only', async () => {
    const { res, body } = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies`,
      {
        method: 'POST',
        token: rohanToken,
        body: { text: '  Thank you Priya!  ' },
      }
    );

    assert.equal(res.status, 201);
    assert.equal(body.data.reply.text, 'Thank you Priya!');
    assert.equal(body.data.reply.author._id, rohan._id.toString());
    assert.equal(body.data.reply.author.username, 'rohan_m');
    assert.equal('password' in body.data.reply.author, false);
    assert.equal('email' in body.data.reply.author, false);
    assert.equal(body.data.replyCount, 1);
  });

  it('rejects invalid ObjectIds, missing post/comment/reply, invalid text, and unexpected fields', async () => {
    const badIds = await authedFetch('/api/posts/not-an-id/comments/also-bad/replies', {
      method: 'POST',
      body: { text: 'Hi' },
    });
    assert.equal(badIds.res.status, 400);
    assert.equal(badIds.body.error.code, 'INVALID_ID');

    const badReplyId = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies/bad-id`,
      { method: 'DELETE' }
    );
    assert.equal(badReplyId.res.status, 400);

    const missingPost = await authedFetch(
      `/api/posts/${new mongoose.Types.ObjectId()}/comments/${sampleCommentId}/replies`,
      { method: 'POST', body: { text: 'Hi' } }
    );
    assert.equal(missingPost.res.status, 404);
    assert.equal(missingPost.body.error.code, 'POST_NOT_FOUND');

    const missingComment = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${new mongoose.Types.ObjectId()}/replies`,
      { method: 'POST', body: { text: 'Hi' } }
    );
    assert.equal(missingComment.res.status, 404);
    assert.equal(missingComment.body.error.code, 'COMMENT_NOT_FOUND');

    const missingReply = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies/${new mongoose.Types.ObjectId()}`,
      { method: 'DELETE' }
    );
    assert.equal(missingReply.res.status, 404);
    assert.equal(missingReply.body.error.code, 'REPLY_NOT_FOUND');

    for (const payload of [
      {},
      { text: '   ' },
      { text: 'x'.repeat(501) },
      { text: 'Valid', author: aarav._id.toString() },
      { text: 'Valid', replies: [] },
    ]) {
      const invalid = await authedFetch(
        `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies`,
        { method: 'POST', body: payload }
      );
      assert.equal(invalid.res.status, 400);
    }
  });

  it('enforces authentication, CSRF token, and trusted Origin on reply endpoints', async () => {
    const unauthPost = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies`,
      { method: 'POST', auth: false, body: { text: 'Hi' } }
    );
    assert.equal(unauthPost.res.status, 401);

    const noCsrf = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies`,
      { method: 'POST', includeCsrf: false, body: { text: 'Hi' } }
    );
    assert.equal(noCsrf.res.status, 403);
    assert.equal(noCsrf.body.error.code, 'INVALID_CSRF_TOKEN');

    const badOrigin = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies`,
      { method: 'POST', origin: UNTRUSTED_ORIGIN, body: { text: 'Hi' } }
    );
    assert.equal(badOrigin.res.status, 403);
  });

  it('allows only reply author to delete reply (403 for post owner and parent comment author)', async () => {
    const added = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies`,
      { method: 'POST', token: rohanToken, body: { text: 'My own reply' } }
    );
    const replyId = added.body.data.reply._id;

    // Post owner cannot delete Rohan's reply
    const byPostOwner = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies/${replyId}`,
      { method: 'DELETE', token: aaravToken }
    );
    assert.equal(byPostOwner.res.status, 403);
    assert.equal(byPostOwner.body.error.code, 'FORBIDDEN');

    // Parent comment author cannot delete Rohan's reply
    const byCommentAuthor = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies/${replyId}`,
      { method: 'DELETE', token: priyaToken }
    );
    assert.equal(byCommentAuthor.res.status, 403);
    assert.equal(byCommentAuthor.body.error.code, 'FORBIDDEN');

    // Reply author CAN delete their own reply; parent comment stays intact
    const byAuthor = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies/${replyId}`,
      { method: 'DELETE', token: rohanToken }
    );
    assert.equal(byAuthor.res.status, 200);
    assert.equal(byAuthor.body.data.replyCount, 0);
    assert.equal(samplePost.comments.length, 1);
  });

  it('deletes embedded replies when parent comment author deletes the parent comment', async () => {
    await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies`,
      { method: 'POST', token: rohanToken, body: { text: 'Reply 1' } }
    );
    await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies`,
      { method: 'POST', token: aaravToken, body: { text: 'Reply 2' } }
    );

    const delParent = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}`,
      { method: 'DELETE', token: priyaToken }
    );
    assert.equal(delParent.res.status, 200);
    assert.equal(delParent.body.data.commentCount, 0);
    assert.equal(samplePost.comments.length, 0);
  });

  it('paginates replies deterministically with default limit 5 and handles concurrent creates atomically', async () => {
    await Promise.all(
      Array.from({ length: 7 }, (_, idx) =>
        authedFetch(`/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies`, {
          method: 'POST',
          token: idx % 2 === 0 ? rohanToken : priyaToken,
          body: { text: `Concurrent reply ${idx + 1}` },
        })
      )
    );

    const page1 = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies?page=1`,
      { token: aaravToken }
    );
    assert.equal(page1.res.status, 200);
    assert.equal(page1.body.data.replyCount, 7);
    assert.equal(page1.body.data.replies.length, 5);
    assert.equal(page1.body.data.pagination.limit, 5);
    assert.equal(page1.body.data.pagination.hasMore, true);

    const page2 = await authedFetch(
      `/api/posts/${samplePost._id}/comments/${sampleCommentId}/replies?page=2&limit=5`,
      { token: aaravToken }
    );
    assert.equal(page2.res.status, 200);
    assert.equal(page2.body.data.replies.length, 2);
    assert.equal(page2.body.data.pagination.hasMore, false);

    const ids = new Set([
      ...page1.body.data.replies.map((r) => r._id),
      ...page2.body.data.replies.map((r) => r._id),
    ]);
    assert.equal(ids.size, 7);
  });
});
