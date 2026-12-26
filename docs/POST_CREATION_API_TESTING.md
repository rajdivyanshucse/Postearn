# Postearn — Phase 8 Post Creation Testing Report

> **Honesty Rule:** Every result below reflects actually executed tests. Live MongoDB Atlas integration tests are **not** claimed because `backend/.env` (`MONGODB_URI`) is absent in this environment.

---

## 1. Backend Automated Tests (`backend/tests/post.test.js`)

- **Command:** `cd backend && npm test`
- **Result:** **`54 / 54` passed** across 7 suites (`0` failed, `0` skipped, `6.4s`) — includes `7` new `POST /api/posts` tests alongside `16` auth, `21` database, and `10` profile tests.
- **Type:** Isolated HTTP tests using real Express, JWT cookies, CSRF/Origin middleware, Mongoose `Post` validation, and an in-memory `Post`/`User` persistence stub.

| # | Test Case | Status |
| :-: | :--- | :---: |
| 1 | Strictly two Mongoose models (`Post`, `User`) | ✅ Passed |
| 2 | Successful creation trims content, stores authenticated author, returns only safe fields (`likes: []`, `comments: []`, no `password`/`email`/`publicId`) | ✅ Passed |
| 3 | Unauthenticated request rejected (`401 AUTH_REQUIRED`) | ✅ Passed |
| 4 | Missing, empty, whitespace-only, non-string, and `>1000`-char content rejected (`400 VALIDATION_ERROR`) | ✅ Passed |
| 5 | Exact `1000`-character content accepted (`201`) | ✅ Passed |
| 6 | Injected `author`, `userId`, `likes`, `comments`, `image`, and `createdAt` rejected (`400 UNSUPPORTED_POST_FIELD`) | ✅ Passed |
| 7 | Missing CSRF (`403 INVALID_CSRF_TOKEN`), bad Origin (`403`), and missing Origin (`403 UNTRUSTED_ORIGIN`) rejected | ✅ Passed |

---

## 2. Frontend Automated Tests (`frontend/src/tests/postComposer.test.jsx`)

- **Command:** `cd frontend && npm test`
- **Result:** **`26 / 26` passed** across 3 files (`0` failed, `0` skipped, `20.24s`) — includes `5` new composer tests alongside `13` auth and `8` profile tests.

| # | Test Case | Status |
| :-: | :--- | :---: |
| 1 | Renders composer with `0 / 1000` counter; button disabled when empty or whitespace-only | ✅ Passed |
| 2 | Exceeding `1000` chars displays `1001 / 1000` and disables submission | ✅ Passed |
| 3 | Loading state (`Posting...`), duplicate-click prevention, trimming before POST, clears textarea **only** after success | ✅ Passed |
| 4 | Failure preserves draft text, displays API error alert, shows no false success, does not invoke `onPostCreated` | ✅ Passed |
| 5 | Actual API-returned post renders in `"Recently created"` section on `FeedPlaceholder` | ✅ Passed |

---

## 3. Production Frontend Build

- **Command:** `cd frontend && npm run build`
- **Result:** ✅ Passed in `6.54s` (`130` modules; CSS `24.84 kB`, JS `363.11 kB`).

---

## 4. Not Executed in This Environment

- **Live MongoDB Atlas persistence check:** Not executed (`backend/.env` with `MONGODB_URI` and local `mongod` absent).
- **Manual interactive Chrome check:** Not executed (Chrome remote debugging `DevToolsActivePort` unavailable).
