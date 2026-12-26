# Postearn — Post Management API & Frontend Testing (Phase 16)

> **Environment Disclosure:** All backend and frontend automated tests run against **isolated in-memory Mongoose stubs / mocked Cloudinary / mocked Axios** using the real Express app, JWT, CSRF, Origin, and validator middleware. **Live MongoDB Atlas**, **real Cloudinary asset deletion**, and **interactive Chrome browser QA** were **not executed** because `backend/.env`, `frontend/.env`, local `mongod`, live Cloudinary credentials, and Chrome remote debugging (`DevToolsActivePort`) are unavailable in this workspace.

---

## 1. Test Execution Summary

| Suite | Command | Result | Duration |
| :--- | :--- | :---: | :---: |
| Backend (all 14 suites) | `npm test` (`backend/`) | **110 / 110 passed** (`0` failed) | *(full run `exit 0`)* |
| Frontend (all 10 files) | `npm test` (`frontend/`) | **61 / 61 passed** (`0` failed) | `39.94s` |
| Frontend production build | `npm run build` (`frontend/`) | **Passed** (`148` modules) | `7.18s` |
| Backend audit (production) | `npm audit --omit=dev` | **0 vulnerabilities** | — |
| Frontend audit (production) | `npm audit --omit=dev` | **0 vulnerabilities** | — |

*(Note: Backend full `npm audit` retains the same 2 moderate dev-only advisories in `nodemon >=3.1.12` → `minimatch` reported in prior phases.)*

---

## 2. Backend Post Management Coverage (`backend/tests/postManagement.test.js` — 7 tests)

1. Confirms strictly two Mongoose models exist (`Post` and `User`).
2. Fetches single post safely via `GET /api/posts/:postId` (`200`, `400` invalid ID, `404` missing post) omitting `publicId`, `likes[]`, `comments[]`.
3. Edits own post (`PATCH /api/posts/:postId`), trims content, preserves image/likes/comments, and allows clearing caption text on image posts while keeping the image.
4. Rejects unauthenticated (`401`), non-owner edit (`403 FORBIDDEN`), missing post (`404`), invalid ID (`400`), empty/whitespace text-only edit (`400`), `> 1000` chars (`400`), spoofed/unsupported fields (`400 UNSUPPORTED_POST_FIELD`), and missing CSRF / untrusted Origin (`403`).
5. Deletes own post (`DELETE /api/posts/:postId`), removes DB record and calls `deleteImage(publicId)`, rejects non-owner (`403`), missing (`404`), and invalid ID (`400`), and never leaks `publicId`.
6. Handles Cloudinary cleanup exception safely after confirmed DB delete (`200 OK` with `mediaCleanupPending: true`, no `publicId` leaked).
7. Ensures MongoDB deletion failure (`500`) leaves the Cloudinary asset untouched.

---

## 3. Frontend Post Management Coverage (`frontend/src/tests/postManagement.test.jsx` — 4 tests)

1. Renders `Post actions` menu strictly on own posts (never on other users' posts).
2. Inline edit disables Save when unchanged or empty on text-only posts, keeps editor open with error on network failure, and updates content only after confirmed `200 OK`.
3. Delete requires inline confirmation (`Cancel` makes zero calls), keeps post visible on failure, locks duplicate confirm clicks (`Deleting...` disabled), and removes post on confirmed success.
4. Share supports clipboard copy fallback (`Link copied!`) when `navigator.share` is unavailable, uses Web Share API (`Shared!`) when present, and loads `/posts/:postId` detail route cleanly.

---

## 4. Verification Gaps

- Live MongoDB Atlas `findOneAndUpdate` / `findOneAndDelete` execution and real Cloudinary `destroy()` calls remain pending environment credentials.
- Interactive desktop/tablet/mobile Chrome QA remains unverified (`DevToolsActivePort` unavailable).
