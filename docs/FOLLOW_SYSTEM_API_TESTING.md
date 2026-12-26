# Postearn — Follow / Unfollow System API & Frontend Testing (Phase 14)

> **Environment Disclosure:** Automated backend tests — including **transaction commit/abort behavior and standalone compensating fallback** — were executed against **mocked Mongoose sessions and in-memory stubs** using the real Express app, JWT, CSRF, Origin, and validator middleware. **Real MongoDB Atlas transaction execution** and **interactive Chrome browser QA** were **not executed** because `backend/.env`, `frontend/.env`, local `mongod`, and Chrome remote debugging (`DevToolsActivePort`) are unavailable in this workspace.

---

## 1. Test Execution Summary

| Suite | Command | Result | Duration |
| :--- | :--- | :---: | :---: |
| Backend (all 12 suites) | `npm test` (`backend/`) | **97 / 97 passed** (`0` failed) | *(full run `exit 0`)* |
| Frontend (all 8 files) | `npm test` (`frontend/`) | **53 / 53 passed** (`0` failed) | `40.73s` |
| Frontend production build | `npm run build` (`frontend/`) | **Passed** (`141` modules) | `7.68s` |
| Backend audit (production) | `npm audit --omit=dev` | **0 vulnerabilities** | — |
| Frontend audit (production) | `npm audit --omit=dev` | **0 vulnerabilities** | — |

*(Note: Backend full `npm audit` retains the same 2 moderate dev-only advisories in `nodemon >=3.1.12` → `minimatch` reported in prior phases.)*

---

## 2. Backend Follow Test Coverage (`backend/tests/follow.test.js` — 6 tests)

1. Confirms strictly two Mongoose models exist (`Post` and `User`).
2. Follows and unfollows via the **transaction path** (`withTransaction` committed, `endSession` called), updates both users (`following` & `followers`), verifies idempotent duplicate follow and safe repeated unfollow.
3. Aborts transaction cleanly when updating the follower document fails (`aborted: 1`, `ended: 1`), leaving both users unchanged (`500`).
4. Triggers the **standalone compensating fallback** when `withTransaction` throws MongoDB code `20`, verifies both sides update on success, and verifies exact rollback restores the target document when updating the follower fails (`rohan.followers.length === 0`, existing edge to `priya` preserved).
5. Rejects unauthenticated (`401`), self-follow/unfollow (`400 SELF_FOLLOW_NOT_ALLOWED`), invalid ObjectId (`400 INVALID_ID`), nonexistent target user (`404 USER_NOT_FOUND`), spoofed request body (`400 UNSUPPORTED_FOLLOW_FIELD`), missing CSRF (`403 INVALID_CSRF_TOKEN`), and untrusted Origin (`403`).
6. Verifies `GET /api/profiles/:username` returns accurate `isFollowing` (`false` → `true`, own profile `false`) without raw arrays, and verifies bounded `$slice` pagination (`page`, `limit`, `hasMore`), invalid `page=0`/`limit=abc` (`400`), and safe public fields (`_id`, `name`, `username`, `profileImage.url`) on `GET /api/users/:userId/followers` and `/following`.

---

## 3. Frontend Follow Test Coverage (`frontend/src/tests/follow.test.jsx` — 5 tests)

1. Hides `Follow`/`Following` buttons on own profile (`Edit Profile` shown instead); shows `Following` (`aria-pressed="true"`) on another user's profile when `isFollowing: true`.
2. Follows and unfollows with duplicate-click lock (`Following...` disabled during flight), keeps follower count unchanged until server responds, updates counts after confirmation, and handles unfollow.
3. Leaves button and count untouched (no false success) and renders `role="alert"` error when follow API fails.
4. Opens accessible `Followers` modal (`role="dialog"`), handles fetch error + `Retry`, paginates with `Load More`, navigates to a listed user's profile, and closes modal automatically.
5. Opens `Following` modal showing empty state (`Not following anyone yet.`) and dismisses via `Escape`.

---

## 4. Bug Caught & Fixed During Testing

- In the standalone compensating rollback path inside `followService.js`, `await User.findOneAndUpdate({ _id: targetObjectId }, rollbackUpdate)` omitted `.lean()`, leaving a lazy query object unexecuted against the test stub. Adding `.lean()` fixed the rollback and passed all 97 backend tests.

---

## 5. Verification Gaps

- Real multi-document ACID transaction behavior against a live **MongoDB Atlas** replica set remains unverified until `MONGODB_URI` is configured.
- Interactive desktop/tablet/mobile Chrome QA remains unverified (`DevToolsActivePort` unavailable).
