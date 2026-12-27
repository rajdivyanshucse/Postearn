import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-only-jwt-secret-key-that-is-at-least-32-chars-long!';
process.env.NODE_ENV = 'test';
process.env.FRONTEND_URL = 'http://localhost:5173';

const { default: app } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { default: Conversation } = await import('../src/models/Conversation.js');
const { default: Message } = await import('../src/models/Message.js');
const { signAuthToken } = await import('../src/utils/tokenUtils.js');
const { AUTH_COOKIE_NAME, CSRF_COOKIE_NAME } = await import('../src/utils/cookieUtils.js');

const TRUSTED_ORIGIN = 'http://localhost:5173';
const UNTRUSTED_ORIGIN = 'https://evil.example';

const usersStore = new Map();
const convStore = new Map();
const msgStore = [];

const origUserFindById = User.findById.bind(User);
const origConvFind = Conversation.find.bind(Conversation);
const origConvFindById = Conversation.findById.bind(Conversation);
const origConvFindOne = Conversation.findOne.bind(Conversation);
const origConvFindOneAndUpdate = Conversation.findOneAndUpdate.bind(Conversation);
const origMsgFind = Message.find.bind(Message);
const origMsgFindOne = Message.findOne.bind(Message);
const origMsgCreate = Message.create.bind(Message);
const origMsgUpdateMany = Message.updateMany.bind(Message);
const origMsgCountDocuments = Message.countDocuments.bind(Message);
const origMsgAggregate = Message.aggregate.bind(Message);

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

const hydrateParticipants = (conv) => ({
  ...conv,
  participants: conv.participants.map((id) => {
    const u = usersStore.get(String(id));
    return u
      ? { _id: u._id, name: u.name, username: u.username, profileImage: { url: u.profileImage?.url || '' } }
      : null;
  }),
});

const makeConvQuery = (resultFn) => {
  let shouldPopulate = false;
  const chain = {
    sort() { return this; },
    limit() { return this; },
    select() { return this; },
    populate(path) {
      if (path === 'participants') shouldPopulate = true;
      return this;
    },
    lean() {
      return Promise.resolve().then(() => {
        const res = resultFn();
        if (!res) return res;
        if (Array.isArray(res)) {
          return shouldPopulate ? res.map(hydrateParticipants) : res.map((c) => ({ ...c }));
        }
        return shouldPopulate ? hydrateParticipants(res) : { ...res };
      });
    },
  };
  return chain;
};

describe('Backend Direct Messaging System (Phase 25 — Isolated HTTP Tests)', () => {
  let server;
  let baseUrl;
  let aarav;
  let priya;
  let rohan;
  let aaravToken;
  let priyaToken;
  let rohanToken;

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
      token = aaravToken,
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
    User.findById = (id) => {
      const val = usersStore.get(String(id)) || null;
      const chain = {
        select() { return this; },
        lean() { return Promise.resolve(val); },
        then(resolve, reject) { return Promise.resolve(val).then(resolve, reject); },
      };
      return chain;
    };

    Conversation.find = (query) =>
      makeConvQuery(() => {
        const uid = String(query.participants);
        return [...convStore.values()]
          .filter((c) => c.participants.some((p) => String(p) === uid))
          .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
      });

    Conversation.findById = (id) =>
      makeConvQuery(() => convStore.get(String(id)) || null);

    Conversation.findOne = (query) =>
      makeConvQuery(() =>
        [...convStore.values()].find((c) => c.participantKey === query.participantKey) || null
      );

    Conversation.findOneAndUpdate = (query, update, options) =>
      makeConvQuery(() => {
        if (query.participantKey) {
          let existing = [...convStore.values()].find((c) => c.participantKey === query.participantKey);
          if (!existing && options?.upsert) {
            const now = new Date();
            existing = {
              _id: new mongoose.Types.ObjectId(),
              participants: update.$setOnInsert.participants,
              participantKey: query.participantKey,
              lastMessage: { messageId: null, sender: null, text: '', createdAt: null },
              lastMessageAt: update.$setOnInsert.lastMessageAt || now,
              createdAt: now,
              updatedAt: now,
            };
            convStore.set(existing._id.toString(), existing);
          }
          return existing || null;
        }
        const conv = convStore.get(String(query._id));
        if (!conv) return null;
        if (update?.$set?.lastMessage) {
          const incomingAt = new Date(update.$set.lastMessageAt).getTime();
          const currentAt = conv.lastMessageAt ? new Date(conv.lastMessageAt).getTime() : 0;
          if (!conv.lastMessageAt || incomingAt >= currentAt) {
            conv.lastMessage = { ...update.$set.lastMessage };
            conv.lastMessageAt = update.$set.lastMessageAt;
            conv.updatedAt = new Date();
          }
        }
        return conv;
      });

    Message.find = (query) => {
      let lim = 50;
      const chain = {
        sort() { return this; },
        limit(n) { lim = n; return this; },
        select() { return this; },
        lean() {
          const convId = String(query.conversation);
          let rows = msgStore.filter((m) => String(m.conversation) === convId);
          if (query.$or) {
            const ltDate = query.$or[0]?.createdAt?.$lt;
            const eqDate = query.$or[1]?.createdAt;
            const ltId = query.$or[1]?._id?.$lt;
            rows = rows.filter((m) => {
              const mt = new Date(m.createdAt).getTime();
              const ct = new Date(ltDate).getTime();
              return mt < ct || (mt === new Date(eqDate).getTime() && String(m._id) < String(ltId));
            });
          }
          rows.sort((a, b) => {
            const dt = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            if (dt !== 0) return dt;
            return String(b._id).localeCompare(String(a._id));
          });
          return Promise.resolve(rows.slice(0, lim).map((r) => ({ ...r, readBy: [...r.readBy] })));
        },
      };
      return chain;
    };

    Message.findOne = (query) => ({
      select() { return this; },
      lean() {
        const match = msgStore.find(
          (m) =>
            String(m.conversation) === String(query.conversation) &&
            String(m.sender) === String(query.sender) &&
            m.clientMessageId === query.clientMessageId
        );
        return Promise.resolve(match ? { ...match, readBy: [...match.readBy] } : null);
      },
    });

    Message.create = async (data) => {
      if (data.clientMessageId) {
        const dup = msgStore.find(
          (m) =>
            String(m.conversation) === String(data.conversation) &&
            String(m.sender) === String(data.sender) &&
            m.clientMessageId === data.clientMessageId
        );
        if (dup) {
          const err = new Error('Duplicate clientMessageId');
          err.code = 11000;
          throw err;
        }
      }
      const now = new Date();
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        conversation: data.conversation,
        sender: data.sender,
        text: data.text,
        clientMessageId: data.clientMessageId,
        readBy: [...(data.readBy || [])],
        createdAt: now,
        updatedAt: now,
      };
      msgStore.push(doc);
      return doc;
    };

    Message.updateMany = async (query, update) => {
      const convId = String(query.conversation);
      const excludeSender = String(query.sender.$ne);
      const readerId = String(update.$addToSet.readBy);
      let modifiedCount = 0;
      for (const m of msgStore) {
        if (
          String(m.conversation) === convId &&
          String(m.sender) !== excludeSender &&
          !m.readBy.some((id) => String(id) === readerId)
        ) {
          m.readBy.push(update.$addToSet.readBy);
          modifiedCount += 1;
        }
      }
      return { modifiedCount };
    };

    Message.countDocuments = async (query) => {
      const excludeSender = String(query.sender.$ne);
      const readerId = String(query.readBy.$ne);
      const convIds = query.conversation.$in
        ? new Set(query.conversation.$in.map(String))
        : new Set([String(query.conversation)]);
      return msgStore.filter(
        (m) =>
          convIds.has(String(m.conversation)) &&
          String(m.sender) !== excludeSender &&
          !m.readBy.some((id) => String(id) === readerId)
      ).length;
    };

    Message.aggregate = async (pipeline) => {
      const match = pipeline[0].$match;
      const convIds = new Set(match.conversation.$in.map(String));
      const excludeSender = String(match.sender.$ne);
      const readerId = String(match.readBy.$ne);
      const counts = new Map();
      for (const m of msgStore) {
        if (
          convIds.has(String(m.conversation)) &&
          String(m.sender) !== excludeSender &&
          !m.readBy.some((id) => String(id) === readerId)
        ) {
          const cid = String(m.conversation);
          counts.set(cid, (counts.get(cid) || 0) + 1);
        }
      }
      return [...counts.entries()].map(([id, count]) => ({ _id: id, count }));
    };

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => {
    usersStore.clear();
    convStore.clear();
    msgStore.length = 0;

    const mkUser = (name, username, email) => {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        name,
        username,
        email,
        password: 'HashedPassword',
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
  });

  after(async () => {
    User.findById = origUserFindById;
    Conversation.find = origConvFind;
    Conversation.findById = origConvFindById;
    Conversation.findOne = origConvFindOne;
    Conversation.findOneAndUpdate = origConvFindOneAndUpdate;
    Message.find = origMsgFind;
    Message.findOne = origMsgFindOne;
    Message.create = origMsgCreate;
    Message.updateMany = origMsgUpdateMany;
    Message.countDocuments = origMsgCountDocuments;
    Message.aggregate = origMsgAggregate;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('registers exact four approved models (Conversation, Message, Post, User)', () => {
    assert.deepEqual(Object.keys(mongoose.models).sort(), ['Conversation', 'Message', 'Post', 'User']);
  });

  it('creates a conversation, prevents duplicates across both directions, and prevents self-messaging', async () => {
    const selfRes = await authedFetch('/api/messages/conversations', {
      method: 'POST',
      token: aaravToken,
      body: { recipientId: aarav._id.toString() },
    });
    assert.equal(selfRes.res.status, 400);
    assert.equal(selfRes.body.error.code, 'SELF_MESSAGE_NOT_ALLOWED');

    const c1 = await authedFetch('/api/messages/conversations', {
      method: 'POST',
      token: aaravToken,
      body: { recipientId: priya._id.toString() },
    });
    assert.equal(c1.res.status, 200);
    assert.equal(c1.body.data.conversation.otherUser.username, 'priya_v');
    assert.equal('email' in c1.body.data.conversation.otherUser, false);
    assert.equal('password' in c1.body.data.conversation.otherUser, false);

    // Reverse direction reuses exact same conversation
    const c2 = await authedFetch('/api/messages/conversations', {
      method: 'POST',
      token: priyaToken,
      body: { recipientId: aarav._id.toString() },
    });
    assert.equal(c2.res.status, 200);
    assert.equal(c2.body.data.conversation._id, c1.body.data.conversation._id);
    assert.equal(convStore.size, 1);
  });

  it('enforces authentication, CSRF, Origin, and strict membership authorization (403 for outsiders)', async () => {
    const unauth = await authedFetch('/api/messages/conversations', { auth: false });
    assert.equal(unauth.res.status, 401);

    const noCsrf = await authedFetch('/api/messages/conversations', {
      method: 'POST',
      includeCsrf: false,
      body: { recipientId: priya._id.toString() },
    });
    assert.equal(noCsrf.res.status, 403);
    assert.equal(noCsrf.body.error.code, 'INVALID_CSRF_TOKEN');

    const badOrigin = await authedFetch('/api/messages/conversations', {
      method: 'POST',
      origin: UNTRUSTED_ORIGIN,
      body: { recipientId: priya._id.toString() },
    });
    assert.equal(badOrigin.res.status, 403);

    const conv = await authedFetch('/api/messages/conversations', {
      method: 'POST',
      token: aaravToken,
      body: { recipientId: priya._id.toString() },
    });
    const convId = conv.body.data.conversation._id;

    // Non-participant Rohan cannot read, send, or mark read
    const readOutsider = await authedFetch(`/api/messages/conversations/${convId}/messages`, {
      token: rohanToken,
    });
    assert.equal(readOutsider.res.status, 403);

    const sendOutsider = await authedFetch(`/api/messages/conversations/${convId}/messages`, {
      method: 'POST',
      token: rohanToken,
      body: { text: 'Sneaking in' },
    });
    assert.equal(sendOutsider.res.status, 403);

    const markOutsider = await authedFetch(`/api/messages/conversations/${convId}/read`, {
      method: 'PATCH',
      token: rohanToken,
    });
    assert.equal(markOutsider.res.status, 403);
  });

  it('validates invalid ObjectIds, empty messages, >2000-char messages, and protected fields', async () => {
    const badId = await authedFetch('/api/messages/conversations/not-an-id/messages');
    assert.equal(badId.res.status, 400);

    const conv = await authedFetch('/api/messages/conversations', {
      method: 'POST',
      token: aaravToken,
      body: { recipientId: priya._id.toString() },
    });
    const convId = conv.body.data.conversation._id;

    for (const payload of [
      {},
      { text: '   ' },
      { text: 'a'.repeat(2001) },
      { text: 'Hello', sender: priya._id.toString() },
    ]) {
      const r = await authedFetch(`/api/messages/conversations/${convId}/messages`, {
        method: 'POST',
        token: aaravToken,
        body: payload,
      });
      assert.equal(r.res.status, 400);
    }
  });

  it('sends messages idempotently, tracks unread counts, marks read, and paginates chronologically', async () => {
    const conv = await authedFetch('/api/messages/conversations', {
      method: 'POST',
      token: aaravToken,
      body: { recipientId: priya._id.toString() },
    });
    const convId = conv.body.data.conversation._id;

    // Idempotent duplicate clientMessageId returns existing message without duplicating
    const m1 = await authedFetch(`/api/messages/conversations/${convId}/messages`, {
      method: 'POST',
      token: aaravToken,
      body: { text: 'Message 1', clientMessageId: 'cid-abc-1' },
    });
    assert.equal(m1.res.status, 201);
    const m1Dup = await authedFetch(`/api/messages/conversations/${convId}/messages`, {
      method: 'POST',
      token: aaravToken,
      body: { text: 'Message 1', clientMessageId: 'cid-abc-1' },
    });
    assert.equal(m1Dup.res.status, 200);
    assert.equal(m1Dup.body.data.message._id, m1.body.data.message._id);

    // Send 4 more messages concurrently
    await Promise.all(
      [2, 3, 4, 5].map((n) =>
        authedFetch(`/api/messages/conversations/${convId}/messages`, {
          method: 'POST',
          token: aaravToken,
          body: { text: `Message ${n}` },
        })
      )
    );

    // Priya has 5 unread messages
    const priyaUnread = await authedFetch('/api/messages/unread-count', { token: priyaToken });
    assert.equal(priyaUnread.body.data.unreadCount, 5);

    const aaravUnread = await authedFetch('/api/messages/unread-count', { token: aaravToken });
    assert.equal(aaravUnread.body.data.unreadCount, 0);

    // Priya lists conversations and sees unreadCount: 5 and lastMessage preview
    const inbox = await authedFetch('/api/messages/conversations', { token: priyaToken });
    assert.equal(inbox.body.data.conversations.length, 1);
    assert.equal(inbox.body.data.conversations[0].unreadCount, 5);
    assert.ok(inbox.body.data.conversations[0].lastMessage.text);

    // Cursor pagination: page 1 (limit 3) + page 2
    const p1 = await authedFetch(`/api/messages/conversations/${convId}/messages?limit=3`, {
      token: priyaToken,
    });
    assert.equal(p1.res.status, 200);
    assert.equal(p1.body.data.messages.length, 3);
    assert.equal(p1.body.data.pagination.hasMore, true);
    assert.ok(p1.body.data.pagination.nextCursor);

    const p2 = await authedFetch(
      `/api/messages/conversations/${convId}/messages?limit=3&cursor=${encodeURIComponent(p1.body.data.pagination.nextCursor)}`,
      { token: priyaToken }
    );
    assert.equal(p2.res.status, 200);
    assert.equal(p2.body.data.messages.length, 2);
    assert.equal(p2.body.data.pagination.hasMore, false);

    // Mark read clears Priya's unread count
    const readRes = await authedFetch(`/api/messages/conversations/${convId}/read`, {
      method: 'PATCH',
      token: priyaToken,
    });
    assert.equal(readRes.res.status, 200);
    assert.equal(readRes.body.data.markedCount, 5);

    const afterRead = await authedFetch('/api/messages/unread-count', { token: priyaToken });
    assert.equal(afterRead.body.data.unreadCount, 0);
  });
});
