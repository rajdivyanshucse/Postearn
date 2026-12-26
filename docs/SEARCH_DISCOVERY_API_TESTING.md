# Postearn — Search & Discovery API & Frontend Testing (Phase 15)

> **Environment Disclosure:** All backend and frontend automated tests run against **isolated in-memory stubs / mocked Axios** with the real Express app, JWT, CSRF, Origin, and validator middleware. **Live MongoDB Atlas** execution and **interactive Chrome browser QA** were **not executed** because `backend/.env`, `frontend/.env`, local `mongod`, and Chrome remote debugging (`DevToolsActivePort`) are unavailable in this workspace.

---

## 1. Test Execution Summary

| Suite | Command | Result | Duration |
| :--- | :--- | :---: | :---: |
| Backend (all 13 suites) | `npm test` (`backend/`) | **103 / 103 passed** (`0` failed) | `12.75s` |
| Frontend (all 9 files) | `npm test` (`frontend/`) | **57 / 57 passed** (`0` failed) | `30.78s` |
| Frontend production build | `npm run build` (`frontend/`) | **Passed** (`146` modules) | `7.58s` |
| Backend audit (production) | `npm audit --omit=dev` | **0 vulnerabilities** | — |
| Frontend audit (production) | `npm audit --omit=dev` | **0 vulnerabilities** | — |

*(Note: Backend full `npm audit` retains the same 2 moderate dev-only advisories in `nodemon >=3.1.12` → `minimatch` reported in prior phases.)*

---

## 2. Backend Search Test Coverage (`backend/tests/search.test.js` — 6 tests)

1. Confirms strictly two Mongoose models exist (`Post` and `User`).
2. Requires authentication (`401 AUTH_REQUIRED`) on both `GET /api/search/users` and `GET /api/search/posts`.
3. Rejects missing, empty, whitespace-only, and `> 100`-char queries (`400 VALIDATION_ERROR`) plus invalid pagination (`page=0`, `limit=abc`, `page=-1`, `limit=0`).
4. Searches users case-insensitively by `username` and `name`, excludes the currently authenticated user, computes `isFollowing` and `followersCount`, omits `password`/`email`/`followers`/`following`/`publicId`, and verifies pagination boundary (`hasMore`).
5. Searches post `content` case-insensitively, verifies image-only posts never match text queries, verifies literal escaping of regex metacharacters (`C++` and `.*` via `escapeRegex`), confirms `likeCount`, `isLiked`, `commentCount`, and omits raw arrays and private fields.
6. Returns `500` cleanly on simulated database failure for both user and post search endpoints.

---

## 3. Frontend Search Test Coverage (`frontend/src/tests/search.test.jsx` — 4 tests)

1. Validates empty submit without calling API, confirms typing does **not** fire per-keystroke requests, executes `People` search on submit, toggles `Follow`/`Following` reusing `followService`, and clears input & results cleanly.
2. Switches from `People` to `Posts` preserving `q=react`, reuses `PostCard` with optimistic like (`2` → `3`), and appends page 2 via `Load More`.
3. Handles error + `Retry` recovery and proves stale `People` responses arriving after switching to `Posts` never overwrite the active tab.
4. Navigates from a `People` result card link to `/profile/:username`.

---

## 4. Test Fix Note

- During the first frontend run, `search.test.jsx` #3 asserted `queryByText('Divyanshu Raj')` was absent after switching to `Posts`, which matched the post's **author name** (`Divyanshu Raj`). Updated the delayed stale mock to use `'Stale Person Result'` so the race guard assertion is unambiguous. All **57 / 57** tests passed cleanly on re-run.

---

## 5. Verification Gaps

- Real MongoDB Atlas regex query behavior and execution plan remain unverified until `MONGODB_URI` is configured.
- Interactive desktop/tablet/mobile Chrome QA remains unverified (`DevToolsActivePort` unavailable).
