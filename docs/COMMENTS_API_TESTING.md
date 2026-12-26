# Postearn — Comments API & Frontend Testing (Phase 12)

> **Environment Disclosure:** Automated backend tests run against isolated in-memory Mongoose stubs with the real Express app, JWT, CSRF, Origin, and validator middleware. **Live MongoDB Atlas** integration and **interactive Chrome browser QA** were **not executed** because `backend/.env`, `frontend/.env`, local `mongod`, and Chrome remote debugging (`DevToolsActivePort`) are unavailable in this workspace.

---

## 1. Test Execution Summary

| Suite | Command | Result | Duration |
| :--- | :--- | :---: | :---: |
| Backend (all 10 suites) | `npm test` (`backend/`) | **83 / 83 passed** (`0` failed) | `14.09s` |
| Frontend (all 6 files) | `npm test` (`frontend/`) | **43 / 43 passed** (`0` failed) | `22.06s` |
| Frontend production build | `npm run build` (`frontend/`) | **Passed** (`136` modules) | `7.98s` |

*Note on first frontend run:* During the initial run executed concurrently alongside backend tests and compliance checks, 2 tests (`like.test.jsx` test #1 and `comments.test.jsx` test #1) exceeded Testing Library's default `1000ms` `findByRole` timeout while rendering the initial loading skeleton under CPU contention. Re-running `npm test` in `frontend/` cleanly passed **43 / 43** with no code changes.

---

## 2. Backend Comments Test Coverage (`backend/tests/comment.test.js` — 7 tests)

1. Confirms strictly two Mongoose models exist (`Post` and `User`).
2. Adds a trimmed comment, derives `author` exclusively from `req.userId`, omits `password`/`email`/`profileImage.publicId`, and returns updated `commentCount`.
3. Rejects unauthenticated (`401`), missing/empty/whitespace/non-string/`> 500`-char payloads (`400`), and injected `author`/`userId`/`createdAt` fields (`400 UNSUPPORTED_COMMENT_FIELD`).
4. Returns `400` for invalid `postId`/`commentId` and `404` (`POST_NOT_FOUND` / `COMMENT_NOT_FOUND`) for missing post or comment.
5. Enforces **comment-author-only deletion**: returns `403 FORBIDDEN` when the parent **post owner** tries to delete another user's comment (leaving `Post.comments` intact), and `200` with decremented `commentCount` when the comment author deletes it.
6. Lists comments chronologically with bounded pagination (`page`, `limit`, `hasMore`), returns empty array for commentless posts, rejects invalid `page=0` (`400`), excludes private author fields, and confirms `GET /api/posts` exposes `commentCount` without raw `comments[]`.
7. Enforces CSRF (`403 INVALID_CSRF_TOKEN`) and Origin (`403`) checks on comment mutations, and returns `500` cleanly on simulated database failure.

---

## 3. Frontend Comments Test Coverage (`frontend/src/tests/comments.test.jsx` — 4 tests)

1. Renders `Comments (2)`, toggles open/close preserving loaded comments with a single `GET`, and renders `Delete` **only** for comments authored by the current user.
2. Handles empty comments state (`No comments yet`), network fetch error alert, and `Retry` recovery.
3. Validates live `0 / 500` counter and `> 500` disable state, preserves draft text on API error, locks duplicate submission while in flight, inserts returned comment immediately on success, clears input, and updates `Comments (1)`.
4. Requires inline `Confirm`/`Cancel` before deleting (Cancel triggers no API call), keeps the comment visible with error alert on failed delete, and removes the comment while updating `Comments (0)` on success.

---

## 4. Regression & Build Checks

- Updated single assertion in `backend/tests/post.test.js` to assert `commentCount === 0` and `'comments' in body.data.post === false` (matching Phase 12 contract).
- All prior suites (`auth`, `database`, `profile`, `post`, `upload`, `feed`, `like`, `postComposer`) passed with zero regressions.
- Production build output: `dist/index.html` (`0.39 kB`), `dist/assets/index-DMtBZ_Qv.css` (`37.56 kB`), `dist/assets/index-BaZJC5lK.js` (`383.64 kB`).

---

## 5. Verification Gaps (Pending Owner/Environment)

- Live MongoDB Atlas testing for concurrent `$push` / `$elemMatch` + `$pull` and `$slice` behavior against a real Atlas cluster.
- Interactive desktop/tablet/mobile browser QA across real cookies and CSRF rotation.
