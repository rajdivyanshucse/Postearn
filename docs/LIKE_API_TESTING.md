# Postearn — Phase 11 Like & Unlike Testing Report

> **Honesty Rule:** Automated tests used isolated in-memory MongoDB stubs and mocked Axios responses. **No live MongoDB Atlas or interactive Chrome tests** were executed in this environment.

---

## 1. Backend Automated Tests (`backend/tests/like.test.js`)

- **Command:** `cd backend && npm test`
- **Result:** **`76 / 76` passed** across 9 suites (`0` failed, `0` skipped, `11.21s`) — includes `7` new like/unlike tests alongside `16` auth, `21` DB, `10` profile, `15` post/image, and `7` feed tests.

| # | Test Case | Status |
| :-: | :--- | :---: |
| 1 | Strictly two Mongoose models (`Post`, `User`) | ✅ Passed |
| 2 | Atomic `$addToSet` like and `$pull` unlike returning `{ postId, isLiked, likeCount }` without raw `likes[]` | ✅ Passed |
| 3 | Idempotent duplicate likes (`likeCount: 1`) and repeated unlikes (`likeCount: 0`, never negative) | ✅ Passed |
| 4 | Multiple distinct users and concurrent like requests produce exact unique set | ✅ Passed |
| 5 | Body-injected `userId` ignored — acting user derived strictly from `req.userId` | ✅ Passed |
| 6 | Rejects unauthenticated (`401`), invalid ID (`400 INVALID_ID`), nonexistent post (`404 POST_NOT_FOUND`), and missing CSRF (`403 INVALID_CSRF_TOKEN`) | ✅ Passed |
| 7 | `GET /api/posts` computes accurate `likeCount` and per-user `isLiked` without exposing raw `likes[]` | ✅ Passed |

---

## 2. Frontend Automated Tests (`frontend/src/tests/like.test.jsx`)

- **Command:** `cd frontend && npm test`
- **Result:** **`39 / 39` passed** across 5 files (`0` failed, `0` skipped, `28.84s`) — includes `4` new like/unlike tests alongside `13` auth, `8` profile, `8` composer, and `6` feed tests.

| # | Test Case | Status |
| :-: | :--- | :---: |
| 1 | Renders liked (`aria-pressed="true"`) and unliked (`aria-pressed="false"`) buttons with accurate counts & labels | ✅ Passed |
| 2 | Immediate optimistic like/unlike, disabled pending state, duplicate-click guard, and server reconciliation | ✅ Passed |
| 3 | API failure rolls back exact `{ isLiked, likeCount }` snapshot and displays inline per-post error | ✅ Passed |
| 4 | Newly created post is immediately likeable and like states remain consistent across `Load More` | ✅ Passed |

---

## 3. Production Build

- **`cd frontend && npm run build`:** ✅ Passed in `7.70s` (`134` modules; CSS `31.95 kB`, JS `373.32 kB`).

---

## 4. Not Executed in This Environment

- **Live MongoDB Atlas concurrency verification:** Not executed (`backend/.env` with `MONGODB_URI` absent).
- **Manual interactive Chrome visual QA:** Not executed (`DevToolsActivePort` unavailable).
