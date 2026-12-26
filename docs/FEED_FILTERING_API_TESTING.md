# Postearn — Feed Filtering & Sorting API & Frontend Testing (Phase 13)

> **Environment Disclosure:** Automated backend tests run against isolated in-memory Mongoose stubs with the real Express app, JWT, CSRF, Origin, and validator middleware. **Live MongoDB Atlas** integration (including real aggregation pipeline execution against Atlas) and **interactive Chrome browser QA** were **not executed** because `backend/.env`, `frontend/.env`, local `mongod`, and Chrome remote debugging (`DevToolsActivePort`) are unavailable in this workspace.

---

## 1. Test Execution Summary

| Suite | Command | Result | Duration |
| :--- | :--- | :---: | :---: |
| Backend (all 11 suites) | `npm test` (`backend/`) | **91 / 91 passed** (`0` failed) | `11.47s` |
| Frontend (all 7 files) | `npm test` (`frontend/`) | **48 / 48 passed** (`0` failed) | `26.65s` |
| Frontend production build | `npm run build` (`frontend/`) | **Passed** (`138` modules) | `7.07s` |
| Backend audit (production) | `npm audit --omit=dev` | **0 vulnerabilities** | — |
| Backend audit (all) | `npm audit` | **2 moderate** (dev-only: `nodemon` → `minimatch`) | — |
| Frontend audit (all) | `npm audit` | **0 vulnerabilities** | — |

---

## 2. Backend Filtering & Sorting Test Coverage (`backend/tests/feedFilterSort.test.js` — 8 tests)

1. Confirms strictly two Mongoose models exist (`Post` and `User`).
2. Requires authentication (`401 AUTH_REQUIRED`) on filtered/sorted `GET /api/posts?sort=popular&type=image`.
3. Defaults to `sort=newest` and `type=all`, echoing `filters: { sort: 'newest', type: 'all' }` and sorting `{ createdAt: -1, _id: -1 }`.
4. Sorts `oldest`-first with deterministic `_id` tie-breaking across identical timestamps and keyset pagination (`{ createdAt: 1, _id: 1 }`).
5. Filters `type=all`, `type=text`, and `type=image`, verifying posts containing **both** text and an image appear in **both** `text` and `image` filters.
6. Sorts `sort=popular` by `likeCount` desc, `createdAt` desc, `_id` desc via `Post.aggregate` + batched `Post.populate`, paginates deterministically with `likeCount` cursor, omits raw `likes[]`/`comments[]`/private author fields, and combines cleanly with `type=image`.
7. Rejects invalid `sort` (`400 INVALID_SORT`), invalid `type` (`400 INVALID_TYPE`), mismatched sort cursor (`400 INVALID_CURSOR`), and `popular` cursor missing `likeCount` (`400 INVALID_CURSOR`).
8. Returns `500` cleanly when `Post.aggregate` fails.

---

## 3. Frontend Filtering & Sorting Test Coverage (`frontend/src/tests/feedFilterSort.test.jsx` — 5 tests)

1. Defaults to `Newest` + `All posts` and sends `{ limit: 10, sort: 'newest', type: 'all' }` to `GET /api/posts`.
2. Switching `sort` to `Most liked` resets cursor (omits `cursor`), updates feed and preserves `isLiked`/`likeCount`; switching `type` to `Image posts` preserves active `sort`/`type` params during `Load More`.
3. Guards rapid selector changes (`oldest` → `popular`) using monotonic `feedRequestIdRef` so a delayed `oldest` response never overwrites the newer `popular` feed.
4. Shows error + `Try Again` recovery and empty state (`No posts yet`) on filtered feed requests.
5. Handles newly created text-only post while viewing `Image posts` by keeping the filtered feed pure and displaying a contextual switch-filter status notice.

---

## 4. Verification Gaps & Resolution Notes

- Fixed initial test assertion in `feedFilterSort.test.jsx` test #5 where `screen.findByRole('status')` matched both `PostComposer`'s confirmation and `FeedPage`'s `feedNotice`.
- Raised Testing Library `asyncUtilTimeout` to `3000ms` in `frontend/src/tests/setup.js` to eliminate flaky default `1000ms` timeouts during parallel Vitest execution (`like.test.jsx` & `comments.test.jsx` now pass cleanly on every run).
- Live MongoDB Atlas query/aggregation execution and interactive Chrome browser verification remain pending environment setup.
