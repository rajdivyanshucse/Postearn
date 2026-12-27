# Postearn V2 — Phase 25: Direct Messaging API Testing

> **Note:** All automated tests below are **isolated HTTP unit/regression tests** (`node:test`) and **mocked UI tests** (`vitest` + React Testing Library). They are distinct from live MongoDB Atlas end-to-end tests.

---

## 1. Backend Test Suite (`backend/tests/message.test.js`)

Run: `cd backend && npm test`

**Result:** **134 / 134 passed** (17 suites, `0` failed, `22.58s`) — includes 5 comprehensive multi-assertion tests in `message.test.js`:

| Test Case | Verified Behavior | Result |
| :--- | :--- | :---: |
| Approved models registered | `['Conversation', 'Message', 'Post', 'User']` | PASS |
| Conversation create / reuse / self-block | Self-message returns `400 SELF_MESSAGE_NOT_ALLOWED`; reverse creation reuses identical `_id`; `convStore.size === 1`; no private fields exposed | PASS |
| Auth, CSRF, Origin & membership | `401` unauth, `403 INVALID_CSRF_TOKEN`, `403` untrusted Origin, `403` outsider read/send/mark-read | PASS |
| Validation & injection | `400` invalid ObjectId, empty/missing/whitespace text, `>2000` chars, injected `sender` field | PASS |
| Idempotent send, unread counts, pagination, mark read | Duplicate `clientMessageId` returns `200` with existing message `_id`; 4 concurrent sends; `unreadCount` `5` for recipient / `0` for sender; reverse keyset cursor pagination (`limit=3` + next page `2`); `PATCH /read` clears unread to `0` | PASS |

---

## 2. Frontend Test Suite (`frontend/src/tests/messages.test.jsx`)

Run: `cd frontend && npm test -- --run`

**Result:** **90 / 90 passed** (15 files, `0` failed, `57.12s`) — includes 4 tests in `messages.test.jsx`:

| Test Case | Verified Behavior | Result |
| :--- | :--- | :---: |
| Empty conversations state | Shows `"No conversations yet"` and `"Find people"` link | PASS |
| Full chat workflow | Displays unread badge, opens chat, marks read via `PATCH .../read`, loads older messages via cursor, preserves draft on failed send, reuses `clientMessageId` on retry, navigates back via mobile `← Back` button | PASS |
| Profile `Message` button | Appears on another user's profile, creates/reuses conversation, navigates to `/messages` | PASS |
| Polling cleanup & 5 themes | Verifies `clearInterval` called on unmount; switches cleanly across Light, Dark, Midnight Blue, Emerald, and Sunset | PASS |

---

## 3. Model-Set Assertion Updates on Existing Backend Tests

Because `app.js` now mounts `/api/messages` (registering `Conversation` and `Message` alongside `Post` and `User`), the 9 `app.js`-importing backend tests had their pre-Phase-25 model-list assertion updated from `['Post', 'User']` to `['Conversation', 'Message', 'Post', 'User']`:
- `auth.test.js`, `comment.test.js`, `feedFilterSort.test.js`, `follow.test.js`, `like.test.js`, `post.test.js`, `profile.test.js`, `reply.test.js`, `search.test.js`

Standalone router/unit tests that do not import `app.js` (`avatar.test.js`, `database.test.js`, `postManagement.test.js`) kept their original `['Post', 'User']` assertions untouched.

---

## 4. Security, Build & Audit Verification

| Check | Result |
| :--- | :--- |
| Backend `npm audit --omit=dev` | `found 0 vulnerabilities` |
| Frontend `npm audit --omit=dev` | `found 0 vulnerabilities` |
| Frontend `npm run build` | Succeeded in `7.14s` (`166` modules) |
| Hardcoded CSS color scan (excl. `tokens.css`) | `0` matches |
| TypeScript / Tailwind / Redux / Socket.IO scan | `0` matches |
| `.env.example` intact & `.env` ignored | Verified via `Test-Path` & `git check-ignore -v` |
| Live MongoDB Atlas DM E2E | Not executed in this session (recommended post-deploy) |
| Interactive Chrome DevTools visual QA | Not executed in this session (recommended post-deploy) |
