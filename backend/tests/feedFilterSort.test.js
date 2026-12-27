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
const { encodeFeedCursor } = await import('../src/utils/postValidators.js');

const usersStore = new Map();
let postsStore = [];
let shouldFailDb = false;
let lastFindFilter = null;
let lastFindSort = null;
let lastAggregatePipeline = null;

const origUserFindById = User.findById.bind(User);
const origPostFind = Post.find.bind(Post);
const origPostAggregate = Post.aggregate.bind(Post);
const origPostPopulate = Post.populate.bind(Post);

const matchesClause = (doc, clause) => {
  if (!clause || Object.keys(clause).length === 0) return true;

  if (clause.$and) {
    return clause.$and.every((sub) => matchesClause(doc, sub));
  }

  if (clause.$or) {
    return clause.$or.some((branch) => matchesClause(doc, branch));
  }

  for (const [field, cond] of Object.entries(clause)) {
    const val = field === 'image.url' ? doc.image?.url : doc[field];

    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !(cond instanceof mongoose.Types.ObjectId)) {
      if ('$type' in cond && cond.$type === 'string' && typeof val !== 'string') return false;
      if ('$ne' in cond && val === cond.$ne) return false;
      if ('$lt' in cond) {
        if (val instanceof Date) {
          if (!(val.getTime() < cond.$lt.getTime())) return false;
        } else if (val instanceof mongoose.Types.ObjectId) {
          if (!(val.toString().localeCompare(cond.$lt.toString()) < 0)) return false;
        } else if (!(val < cond.$lt)) {
          return false;
        }
      }
      if ('$gt' in cond) {
        if (val instanceof Date) {
          if (!(val.getTime() > cond.$gt.getTime())) return false;
        } else if (val instanceof mongoose.Types.ObjectId) {
          if (!(val.toString().localeCompare(cond.$gt.toString()) > 0)) return false;
        } else if (!(val > cond.$gt)) {
          return false;
        }
      }
      continue;
    }

    if (cond instanceof Date) {
      if (!(val instanceof Date) || val.getTime() !== cond.getTime()) return false;
    } else if (cond instanceof mongoose.Types.ObjectId) {
      if (!val || val.toString() !== cond.toString()) return false;
    } else if (val !== cond) {
      return false;
    }
  }

  return true;
};

const sortDocs = (docs, sortSpec) => {
  const entries = Object.entries(sortSpec || {});
  return [...docs].sort((a, b) => {
    for (const [field, dir] of entries) {
      const av = a[field];
      const bv = b[field];
      let cmp = 0;
      if (av instanceof Date && bv instanceof Date) {
        cmp = av.getTime() - bv.getTime();
      } else if (av instanceof mongoose.Types.ObjectId && bv instanceof mongoose.Types.ObjectId) {
        cmp = av.toString().localeCompare(bv.toString());
      } else {
        cmp = av - bv;
      }
      if (cmp !== 0) return dir * cmp;
    }
    return 0;
  });
};

describe('Backend Feed Filtering & Sorting (Phase 13 — Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let aarav;
  let priya;
  let aaravToken;

  const makePost = ({
    idHex,
    content = '',
    imageUrl = '',
    author,
    likes = [],
    comments = [],
    createdAt,
  }) => {
    const _id = idHex ? new mongoose.Types.ObjectId(idHex) : new mongoose.Types.ObjectId();
    const doc = {
      _id,
      content,
      image: { url: imageUrl, publicId: imageUrl ? `postearn/posts/${_id}` : '' },
      author: author._id,
      likes,
      comments,
      createdAt: new Date(createdAt),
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
      lastFindFilter = filter;
      let sortSpec = { createdAt: -1, _id: -1 };
      let maxLimit = 50;

      return {
        sort(spec) {
          sortSpec = spec;
          lastFindSort = spec;
          return this;
        },
        limit(n) {
          maxLimit = n;
          return this;
        },
        select() { return this; },
        populate() { return this; },
        async lean() {
          if (shouldFailDb) throw new Error('Simulated MongoDB failure');
          const matched = sortDocs(
            postsStore.filter((doc) => matchesClause(doc, filter)),
            sortSpec
          ).slice(0, maxLimit);

          return matched.map((doc) => {
            const authorDoc = usersStore.get(doc.author.toString());
            return {
              _id: doc._id,
              content: doc.content,
              image: { url: doc.image?.url || '' },
              likes: [...doc.likes],
              comments: doc.comments.map((c) => ({ _id: c._id })),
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
    };

    Post.aggregate = async (pipeline) => {
      lastAggregatePipeline = pipeline;
      if (shouldFailDb) throw new Error('Simulated MongoDB aggregate failure');

      let working = postsStore.map((doc) => ({ ...doc }));
      let currentUserObjId = null;

      for (const stage of pipeline) {
        if (stage.$match) {
          working = working.filter((doc) => matchesClause(doc, stage.$match));
        } else if (stage.$addFields) {
          working = working.map((doc) => ({
            ...doc,
            likeCount: Array.isArray(doc.likes) ? doc.likes.length : 0,
          }));
        } else if (stage.$sort) {
          working = sortDocs(working, stage.$sort);
        } else if (stage.$limit) {
          working = working.slice(0, stage.$limit);
        } else if (stage.$project) {
          const isLikedExpr = stage.$project.isLiked;
          if (isLikedExpr && Array.isArray(isLikedExpr.$in)) {
            currentUserObjId = isLikedExpr.$in[0];
          }
          working = working.map((doc) => {
            const likesArr = Array.isArray(doc.likes) ? doc.likes : [];
            const isLiked = currentUserObjId
              ? likesArr.some((id) => id.toString() === currentUserObjId.toString())
              : false;
            return {
              _id: doc._id,
              content: doc.content,
              image: { url: doc.image?.url || '' },
              author: doc.author,
              likeCount: typeof doc.likeCount === 'number' ? doc.likeCount : likesArr.length,
              isLiked,
              commentCount: Array.isArray(doc.comments) ? doc.comments.length : 0,
              createdAt: doc.createdAt,
            };
          });
        }
      }

      return working;
    };

    Post.populate = async (docs) => {
      for (const doc of docs) {
        const authorDoc = usersStore.get(doc.author?.toString());
        doc.author = authorDoc
          ? {
              _id: authorDoc._id,
              name: authorDoc.name,
              username: authorDoc.username,
              profileImage: { url: authorDoc.profileImage?.url || '' },
            }
          : null;
      }
      return docs;
    };

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    postsStore = [];
    shouldFailDb = false;
    lastFindFilter = null;
    lastFindSort = null;
    lastAggregatePipeline = null;

    aarav = new User({
      name: 'Aarav Sharma',
      username: 'aarav_sharma',
      email: 'aarav@example.com',
      password: 'HashedPassword123',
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
    Post.aggregate = origPostAggregate;
    Post.populate = origPostPopulate;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('keeps strictly two Mongoose models (Post and User)', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Conversation', 'Message', 'Post', 'User']);
  });

  it('requires authentication for filtered and sorted feed requests', async () => {
    const { res, body } = await getFeed('?sort=popular&type=image', { auth: false });
    assert.equal(res.status, 401);
    assert.equal(body.error.code, 'AUTH_REQUIRED');
  });

  it('defaults to sort=newest and type=all and echoes applied filters', async () => {
    makePost({ idHex: '660000000000000000000001', content: 'Older', author: aarav, createdAt: '2026-12-26T06:00:00.000Z' });
    makePost({ idHex: '660000000000000000000002', content: 'Newer', author: priya, createdAt: '2026-12-26T08:00:00.000Z' });

    const { res, body } = await getFeed();
    assert.equal(res.status, 200);
    assert.deepEqual(body.data.filters, { sort: 'newest', type: 'all' });
    assert.deepEqual(body.data.posts.map((p) => p.content), ['Newer', 'Older']);
    assert.deepEqual(lastFindSort, { createdAt: -1, _id: -1 });
  });

  it('sorts oldest-first with deterministic _id tie-breaking and keyset pagination', async () => {
    const sameTs = '2026-12-26T07:00:00.000Z';
    makePost({ idHex: '660000000000000000000003', content: 'Third', author: aarav, createdAt: '2026-12-26T09:00:00.000Z' });
    makePost({ idHex: '660000000000000000000001', content: 'Same-1', author: aarav, createdAt: sameTs });
    makePost({ idHex: '660000000000000000000002', content: 'Same-2', author: priya, createdAt: sameTs });

    const collected = [];
    let cursor = null;
    do {
      const q = cursor
        ? `?sort=oldest&limit=2&cursor=${encodeURIComponent(cursor)}`
        : '?sort=oldest&limit=2';
      const { res, body } = await getFeed(q);
      assert.equal(res.status, 200);
      assert.deepEqual(body.data.filters, { sort: 'oldest', type: 'all' });
      collected.push(...body.data.posts.map((p) => p.content));
      cursor = body.data.pagination.hasMore ? body.data.pagination.nextCursor : null;
    } while (cursor);

    assert.deepEqual(collected, ['Same-1', 'Same-2', 'Third']);
    assert.deepEqual(lastFindSort, { createdAt: 1, _id: 1 });
  });

  it('filters text and image posts accurately, placing text+image posts in BOTH filters', async () => {
    makePost({ content: 'Only text', author: aarav, createdAt: '2026-12-26T06:00:00.000Z' });
    makePost({
      content: '',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/img-only.jpg',
      author: priya,
      createdAt: '2026-12-26T07:00:00.000Z',
    });
    makePost({
      content: 'Both text and image',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/both.jpg',
      author: aarav,
      createdAt: '2026-12-26T08:00:00.000Z',
    });

    const allRes = await getFeed('?type=all');
    assert.equal(allRes.res.status, 200);
    assert.equal(allRes.body.data.posts.length, 3);

    const textRes = await getFeed('?type=text');
    assert.equal(textRes.res.status, 200);
    assert.deepEqual(textRes.body.data.posts.map((p) => p.content), ['Both text and image', 'Only text']);
    assert.deepEqual(lastFindFilter, { content: { $type: 'string', $ne: '' } });

    const imageRes = await getFeed('?type=image');
    assert.equal(imageRes.res.status, 200);
    assert.deepEqual(
      imageRes.body.data.posts.map((p) => p.image.url),
      [
        'https://res.cloudinary.com/demo/image/upload/v1/both.jpg',
        'https://res.cloudinary.com/demo/image/upload/v1/img-only.jpg',
      ]
    );
  });

  it('sorts popular posts by likeCount desc, createdAt desc, _id desc with bounded pagination and safe fields', async () => {
    const u1 = new mongoose.Types.ObjectId();
    const u2 = new mongoose.Types.ObjectId();
    const u3 = new mongoose.Types.ObjectId();

    makePost({
      idHex: '660000000000000000000010',
      content: 'Top 3 likes',
      author: priya,
      likes: [aarav._id, u1, u2],
      comments: [{ _id: new mongoose.Types.ObjectId(), text: 'Secret raw comment' }],
      createdAt: '2026-12-26T06:00:00.000Z',
    });
    makePost({
      idHex: '660000000000000000000011',
      content: 'Tie 2 likes older',
      author: aarav,
      likes: [u1, u2],
      createdAt: '2026-12-26T07:00:00.000Z',
    });
    makePost({
      idHex: '660000000000000000000012',
      content: 'Tie 2 likes newer',
      author: priya,
      likes: [aarav._id, u3],
      createdAt: '2026-12-26T08:00:00.000Z',
    });
    makePost({
      idHex: '660000000000000000000013',
      content: 'Zero likes',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/zero.jpg',
      author: aarav,
      likes: [],
      createdAt: '2026-12-26T09:00:00.000Z',
    });

    const page1 = await getFeed('?sort=popular&limit=2');
    assert.equal(page1.res.status, 200);
    assert.deepEqual(page1.body.data.filters, { sort: 'popular', type: 'all' });
    assert.deepEqual(page1.body.data.posts.map((p) => p.content), ['Top 3 likes', 'Tie 2 likes newer']);
    assert.equal(page1.body.data.posts[0].likeCount, 3);
    assert.equal(page1.body.data.posts[0].isLiked, true);
    assert.equal(page1.body.data.posts[0].commentCount, 1);
    assert.equal('likes' in page1.body.data.posts[0], false);
    assert.equal('comments' in page1.body.data.posts[0], false);
    assert.equal('password' in page1.body.data.posts[0].author, false);
    assert.equal('email' in page1.body.data.posts[0].author, false);
    assert.equal(page1.body.data.pagination.hasMore, true);
    assert.ok(Array.isArray(lastAggregatePipeline));

    const page2 = await getFeed(
      `?sort=popular&limit=2&cursor=${encodeURIComponent(page1.body.data.pagination.nextCursor)}`
    );
    assert.equal(page2.res.status, 200);
    assert.deepEqual(page2.body.data.posts.map((p) => p.content), ['Tie 2 likes older', 'Zero likes']);
    assert.equal(page2.body.data.posts[0].isLiked, false);
    assert.equal(page2.body.data.pagination.hasMore, false);

    // Combine sort=popular with type=image
    const popularImages = await getFeed('?sort=popular&type=image');
    assert.equal(popularImages.res.status, 200);
    assert.deepEqual(popularImages.body.data.posts.map((p) => p.content), ['Zero likes']);
  });

  it('rejects invalid sort, invalid type, and mismatched/malformed cursors with 400', async () => {
    const badSort = await getFeed('?sort=trending');
    assert.equal(badSort.res.status, 400);
    assert.equal(badSort.body.error.code, 'INVALID_SORT');

    const badType = await getFeed('?type=video');
    assert.equal(badType.res.status, 400);
    assert.equal(badType.body.error.code, 'INVALID_TYPE');

    const newestCursor = encodeFeedCursor('2026-12-26T08:00:00.000Z', '660000000000000000000001', {
      sort: 'newest',
    });
    const wrongSortCursor = await getFeed(`?sort=oldest&cursor=${encodeURIComponent(newestCursor)}`);
    assert.equal(wrongSortCursor.res.status, 400);
    assert.equal(wrongSortCursor.body.error.code, 'INVALID_CURSOR');

    const popularNoLikeCount = Buffer.from(
      JSON.stringify({ sort: 'popular', createdAt: '2026-12-26T08:00:00.000Z', id: '660000000000000000000001' })
    ).toString('base64url');
    const badPopularCursor = await getFeed(`?sort=popular&cursor=${encodeURIComponent(popularNoLikeCount)}`);
    assert.equal(badPopularCursor.res.status, 400);
    assert.equal(badPopularCursor.body.error.code, 'INVALID_CURSOR');
  });

  it('returns 500 cleanly when aggregate fails for popular sort', async () => {
    shouldFailDb = true;
    const { res, body } = await getFeed('?sort=popular');
    assert.equal(res.status, 500);
    assert.equal(body.success, false);
  });
});
