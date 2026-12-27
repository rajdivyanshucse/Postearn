# Postearn V2 — Phase 25: Direct Messaging Implementation

> **Scope:** Complete one-to-one direct messaging and chat system built on REST APIs, visibility-aware polling (`5s`), cursor pagination, atomic unread tracking, and full five-theme responsive CSS Modules — zero WebSockets, zero extra dependencies, zero changes to `User` or `Post`.

---

## 1. Database Architecture & Indexes

Because direct messages require independently queryable histories, unread counts, and pagination without inflating `User` or `Post` documents, Phase 25 introduces **two dedicated Mongoose models**:

### `Conversation` (`conversations` collection) — `backend/src/models/Conversation.js`

| Field | Type | Notes |
| :--- | :--- | :--- |
| `participants` | `[ObjectId]` (ref `User`) | Required, strictly 2 distinct users, stored sorted lexicographically. |
| `participantKey` | `String` (unique, immutable) | Canonical `"<smallerId>:<largerId>"` key enforcing **one unique 1-to-1 conversation at DB level**. |
| `lastMessage` | Subdocument (`_id: false`) | `{ messageId, sender, text, createdAt }` preview snapshot (eliminates N+1 inbox queries). |
| `lastMessageAt` | `Date` | Updated conditionally (`$lte`) when newer messages arrive; drives inbox sort. |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true`. |

**Indexes:**
- `{ participantKey: 1 }` (`unique: true`) — guarantees zero duplicate 1-to-1 conversations even under concurrent requests.
- `{ participants: 1, lastMessageAt: -1 }` — fast sorted inbox lookup.

### `Message` (`messages` collection) — `backend/src/models/Message.js`

| Field | Type | Notes |
| :--- | :--- | :--- |
| `conversation` | `ObjectId` (ref `Conversation`, immutable) | Owning conversation. |
| `sender` | `ObjectId` (ref `User`, immutable) | Strictly derived from authenticated `req.userId`. |
| `text` | `String` | Trimmed, required, `1–2000` characters. |
| `clientMessageId` | `String` (optional) | Idempotency key (`<= 64` chars, `[a-zA-Z0-9_-]`) preventing duplicate messages on retries. |
| `readBy` | `[ObjectId]` (ref `User`) | Initialized with `[sender]`; updated atomically via `$addToSet`. |
| `createdAt`, `updatedAt` | `Date` | Mongoose `timestamps: true`. |

**Indexes:**
- `{ conversation: 1, createdAt: -1, _id: -1 }` — zero-sort reverse keyset cursor pagination.
- `{ conversation: 1, sender: 1, readBy: 1 }` — efficient unread count aggregation & updates.
- `{ conversation: 1, sender: 1, clientMessageId: 1 }` (`unique: true, sparse: true`) — prevents duplicate sends on retried requests while allowing omitted keys.

> **Cloudinary:** Text-only messaging does **not** invoke Cloudinary anywhere.

---

## 2. Backend API Endpoints

Mounted at `/api/messages` in `backend/src/app.js`:

| Method | Endpoint | Middleware | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/messages/unread-count` | `requireAuth` | Return `{ unreadCount }` across all caller conversations. |
| `GET` | `/api/messages/conversations?limit=30` | `requireAuth` | List caller conversations sorted by `lastMessageAt` desc, with unread counts computed in a **single `$group` aggregation** (zero N+1). |
| `POST` | `/api/messages/conversations` | `validateOrigin` → `verifyCsrfToken` → `requireAuth` | Create or retrieve unique 1-to-1 conversation for `{ recipientId }`. Rejects self-messaging (`400 SELF_MESSAGE_NOT_ALLOWED`). |
| `GET` | `/api/messages/conversations/:conversationId/messages?limit=20&cursor=...` | `requireAuth` | Cursor-paginated history returned chronologically (`oldest → newest` within each page). |
| `POST` | `/api/messages/conversations/:conversationId/messages` | `validateOrigin` → `verifyCsrfToken` → `requireAuth` → `messageLimiter` | Send text message (`1–2000` chars, optional `clientMessageId`). Returns `201` (or `200` on idempotent duplicate retry). |
| `PATCH` | `/api/messages/conversations/:conversationId/read` | `validateOrigin` → `verifyCsrfToken` → `requireAuth` | Atomically mark incoming unread messages as read (`$addToSet`). |

---

## 3. Authorization & Security Controls

- **Authentication required** on every `/api/messages/*` endpoint (`401 AUTH_REQUIRED`).
- **CSRF + Origin enforcement** on `POST` and `PATCH` routes (`validateOrigin` + `verifyCsrfToken`).
- **Membership verification** (`assertConversationMember`) on every conversation-specific endpoint — non-participants receive `403 FORBIDDEN`.
- **Sender identity** comes exclusively from `req.userId`; request-body `sender` or extra fields are rejected (`400 UNSUPPORTED_MESSAGE_FIELD`).
- **Strict ObjectId validation** (`400 INVALID_ID` / `INVALID_RECIPIENT_ID`).
- **Rate limiting:** `messageLimiter` (`30` messages / minute) applied to `POST .../messages`.
- **Safe serialization:** Never exposes `password`, `email`, `publicId`, or raw `readBy`/`participants` arrays.
- **NoSQL injection prevention:** Explicit field allowlists, strict string checks, ObjectId casting before queries.

---

## 4. Pagination & Polling Strategy

### Cursor Pagination
- Default `limit = 20`, max `limit = 50`.
- Server fetches newest-first matching `{ conversation: 1, createdAt: -1, _id: -1 }` with `limit + 1` to compute `hasMore` and `nextCursor`, then reverses each page so messages render chronologically (`oldest → newest`).
- Clicking **Load older messages** prepends older pages deduplicated by `_id`.

### Lightweight Polling
- Polls every **`5000ms`** while a conversation is open and `!document.hidden`.
- Listens to `document.visibilitychange` to immediately refresh when returning to a hidden tab.
- Clears timers cleanly on unmount and conversation switches.
- Monotonic sequence ref (`historySeqRef`) discards stale responses so slower polls never overwrite newer conversations or newly sent messages.
- Polled messages merge with loaded history deduplicated by `_id`, keeping chronological order.

---

## 5. Frontend Architecture

- **Service:** `frontend/src/services/messageService.js`
- **Components:** `ConversationList`, `ConversationItem`, `ChatWindow`, `MessageBubble`, `MessageComposer` (each with dedicated CSS Module using semantic tokens only)
- **Page:** `frontend/src/pages/MessagesPage.jsx` mounted as protected `/messages` route in `App.jsx`
- **Navigation integration:**
  - `Message` button on other users' profiles (`Profile.jsx`) — starts/reuses conversation and redirects to `/messages?conversation=<id>`.
  - `Messages` link in `FeedPage.jsx` and `SearchPage.jsx` headers.
- **Mobile responsive (`<= 767px`):** Shows either Conversation List or Chat Window (never squeezed together), with `← Back` button, `16px` composer input, `44px` touch targets, and zero horizontal overflow across `360px`–`1440px`.
- **Five themes:** Light, Dark, Midnight Blue, Emerald, Sunset (`0` hardcoded colors outside `tokens.css`).

---

## 6. Verification Results & Known Limitations

- **Backend tests (`npm test`):** **134 / 134 passed** (17 suites, `0` failed, `22.58s`).
- **Frontend tests (`npm test -- --run`):** **90 / 90 passed** (15 files, `0` failed, `57.12s`).
- **Production build (`npm run build`):** **Succeeded** in `7.14s` (`166` modules, `dist/assets/index-DOYB7PIj.css 91.00 kB`, `dist/assets/index-C6_lxNPa.js 462.54 kB`).
- **Dependency audits (`npm audit --omit=dev`):** **0 vulnerabilities** (backend & frontend).
- **Stack compliance:** `0` TypeScript files, `0` Tailwind/Redux/Socket.IO packages, `0` hardcoded CSS colors outside `tokens.css`.
- **Environment templates:** `backend/.env.example` and `frontend/.env.example` present; `.env` files confirmed gitignored.
- **Limitations:**
  - **Live MongoDB Atlas & Browser QA:** Automated tests in this phase used isolated HTTP/jsdom harnesses (not live Atlas writes or interactive Chrome DevTools clicking). Full live Atlas index creation & E2E smoke test should be run after owner approves committing, pushing, and deploying to Render & Vercel.
  - **Polling vs WebSockets:** 5-second REST polling trades sub-second delivery for simplicity, zero extra dependencies, and full compatibility with free-tier serverless/Render proxies.
  - **Header unread badge:** `GET /api/messages/unread-count` is live and tested on the backend, and unread counts display directly inside `ConversationItem` on `/messages`; Feed header renders a clean `Messages` link without extra mount-time API calls.
