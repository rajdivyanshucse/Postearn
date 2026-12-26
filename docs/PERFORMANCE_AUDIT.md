# Postearn — Performance Audit (Phase 18)

> **Scope:** Static and query-plan-level performance review of MongoDB queries/indexes, Express middleware/limits, and React rendering/memory patterns. No premature optimization libraries or schema changes introduced.

---

## 1. Performance Findings Register

| ID | Area / Issue | Severity | Affected File(s) | Fixed? | Change Made | Verification | Remaining Limitations |
| :--- | :--- | :---: | :--- | :---: | :--- | :--- | :--- |
| **PERF-01** | Unbounded `page` parameter allowed massive MongoDB `.skip()` / `$slice` offsets in search, comments, and follow lists. | **Medium** | `searchValidators.js`, `followValidators.js`, `postValidators.js` | **Yes** | Capped `page <= 1000` (`400 INVALID_PAGE`). | Code review + full backend tests. | Deep offset scans up to page 1000 are still `O(skip)`. |
| **PERF-02** | `GET /api/search/users` and `GET /api/search/posts` use unanchored case-insensitive regex (`new RegExp(escapedQ, 'i')`). | **Low (Scale)** | `backend/src/services/searchService.js` | **Documented (No schema change)** | Kept literal-escaped regex to preserve partial substring search (`$text` fails substring matching). Bounded by `limit <= 20`, `q <= 100`, `page <= 1000`. | `search.test.js`. | At very large scale, migrate to **MongoDB Atlas Search** (Lucene-backed). |
| **PERF-03** | `GET /api/posts?sort=popular` computes `likeCount = $size(likes)` inside aggregation pipeline because no scalar `likeCount` field exists. | **Low (Scale)** | `backend/src/services/postService.js` | **Documented (No schema change)** | Pipeline stays bounded server-side (`$match` → `$addFields` → `$sort` → `$limit: limit + 1`) and never transfers raw `likes[]`/`comments[]` to Node. | `feedFilterSort.test.js`. | At millions of posts, add an indexed scalar `likeCount` updated via `$inc`. |
| **PERF-04** | Profile route accepted arbitrarily long `:username` strings prior to lookup. | **Low** | `backend/src/utils/profileValidators.js` | **Yes** | Added `username.length > 64` guard. | Code review + `profile.test.js`. | None. |
| **PERF-05** | `GET /api/posts` (`newest`/`oldest`), `author` posts, and `users` discovery use existing indexes with zero unnecessary write-amplifying indexes. | **Informational** | `backend/src/models/Post.js`, `User.js` | **Verified Good** | Confirmed `{ createdAt: -1, _id: -1 }` serves `newest` forward and `oldest` in reverse; `{ author: 1, createdAt: -1 }` covers author lookups via left-prefix rule. | Code review + `database.test.js`. | Live Atlas `explain()` verification pending `MONGODB_URI`. |

---

## 2. Backend & Express Efficiency Checklist

- **Payload limits:** `express.json({ limit: '1mb' })`, `express.urlencoded({ limit: '1mb' })`, `multer` memory limit `5 MB` (`files: 1`, `fields: 10`, `fieldSize: 64 KB`).
- **Connection reuse:** `db.js` shares in-flight `connectionPromise` and reuses active `readyState === 1` connection.
- **No N+1 queries:** Feed, search, post detail, comments (`$slice`), and follow lists (`$slice`) all use single batched `.populate()` or `$in` queries.
- **No full-collection reads in Node:** All filtering, sorting, and pagination execute in MongoDB.
- **Atomic writes:** Likes (`$addToSet`/`$pull`), comments (`$push`/`$elemMatch`+`$pull`), post edits/deletes (`author`-scoped `findOneAndUpdate`/`findOneAndDelete`), and follow transactions avoid read-modify-save races.
- **No synchronous heavy work:** `bcrypt` uses async `bcrypt.hash`/`bcrypt.compare`.

---

## 3. React Frontend Efficiency & Memory Checklist

- **Stale request protection:** Monotonic `requestIdRef` guards in `FeedPage`, `SearchPage`, and `FollowListModal` discard delayed out-of-order responses.
- **Duplicate request prevention:** `loadingMoreRef`, `pendingLikeRef`, `fetchingCommentsRef`, `pendingFollowRef`, `submittingRef`, `savingEditRef`, `deletingRef`, and `authBusyRef` / `hasRestoredRef` prevent redundant requests and double submits.
- **Object URL cleanup:** `PostComposer` revokes preview object URLs on remove, replace, submit-success, and component unmount.
- **Event listener cleanup:** `FollowListModal` (`keydown`) and `PostCard` (`mousedown`, `keydown`) properly return cleanup functions from `useEffect`.
- **Lazy media loading:** `PostCard` uses `loading="lazy"` on feed/search post images.
- **Context memoization:** `AuthContext` memoizes its context `value` with `useMemo` and callbacks with `useCallback`.
- **Bundle size (baseline):** Production JS bundle ~`418 kB` (`~132 kB` gzip), CSS ~`58 kB` (`~8 kB` gzip) — clean and lightweight with zero heavy UI frameworks.
