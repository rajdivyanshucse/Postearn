# Postearn — Search & Discovery Implementation (Phase 15)

> **Scope:** Unified search APIs (`GET /api/search/users`, `GET /api/search/posts`) with literal regex escaping, bounded pagination, safe public projections, and dedicated `/search` frontend (`People` and `Posts` categories) reusing `PostCard` and existing `followService`/`postService`.  
> **Deferred Scope:** Hashtags, trending algorithms, personalized recommendations, and advanced search operators are out of scope.  
> **Database Constraint:** Strictly **two** collections (`users`, `posts`), **zero** schema changes, **zero** new indexes.

---

## 1. File Map

### Backend
- `backend/src/utils/searchValidators.js` — `MAX_SEARCH_QUERY_LENGTH` (`100`), `DEFAULT_SEARCH_LIMIT` (`10`), `MAX_SEARCH_LIMIT` (`20`), `escapeRegex(value)` (escapes all RegExp metacharacters), `validateSearchQuery` (`400 VALIDATION_ERROR` for missing/empty/whitespace/`> 100`-char `q`, `400 INVALID_PAGE`, `400 INVALID_LIMIT`).
- `backend/src/services/searchService.js` — `searchUsers` (case-insensitive `username`/`name` match excluding `req.userId`, bounded `skip`/`limit + 1`, safe projection computing `followersCount`/`followingCount`/`isFollowing`) and `searchPosts` (case-insensitive `content` match excluding image-only posts, bounded `skip`/`limit + 1`, single-batch author population, reuses `serializeFeedPost`).
- `backend/src/controllers/searchController.js` — `findUsers`, `findPosts`.
- `backend/src/routes/searchRoutes.js` — mounts `GET /users` and `GET /posts` guarded by `requireAuth`.
- `backend/src/app.js` — mounts `app.use('/api/search', searchRoutes)`.
- `backend/tests/search.test.js` — 6 isolated HTTP tests covering auth, validation, case-insensitive user/post search, self-exclusion, image-only exclusion, regex metacharacter escaping (`C++`, `.*`), pagination boundaries, safe projections, and DB errors.

### Frontend
- `frontend/src/services/searchService.js` — `DEFAULT_SEARCH_LIMIT`, `MAX_SEARCH_QUERY_LENGTH`, `searchUsersRequest`, `searchPostsRequest`.
- `frontend/src/components/search/UserResultCard.jsx` & `UserResultCard.module.css` — avatar initials fallback, name, `@username`, follower count, profile link, and Follow/Following button reusing `followService`.
- `frontend/src/pages/SearchPage.jsx` & `SearchPage.module.css` — `/search` page with explicit submit (prevents per-keystroke floods), Clear button, URL-synced `?q=&tab=people|posts` (defaults to `People`, preserves query across tab switches), monotonic `requestIdRef` stale-response guard, `Load More` pagination with dedupe, reuses `PostCard` with optimistic likes and expandable `CommentsSection`, plus loading/empty/error/retry states.
- `frontend/src/App.jsx` — registers protected `/search` route.
- `frontend/src/pages/FeedPage.jsx` — adds `Search` navigation link in header.
- `frontend/src/tests/search.test.jsx` — 4 Vitest tests covering validation/no-per-keystroke/People+Follow/Clear, tab switching preserving query + `PostCard` like + Load More, error/retry + stale-response race guard, and profile navigation.

---

## 2. Query Validation & Regex Safety

1. `q` is required, must be a string, trimmed before length check, minimum `1` character, maximum `100` characters (`400 VALIDATION_ERROR`).
2. `escapeRegex(q)` replaces every regex metacharacter (`[.*+?^${}()|[\]\\]`) with `\\$&` before constructing `new RegExp(escapedQ, 'i')`.
3. Inputs like `C++` or `.*` match **literally** rather than acting as regex quantifiers or wildcards (prevents arbitrary regex execution and ReDoS).
4. `page` defaults to `1` (`400 INVALID_PAGE` on `< 1` / non-integer); `limit` defaults to `10` and clamps to `20` (`400 INVALID_LIMIT` on `< 1` / non-integer).

---

## 3. API Summary

- **`GET /api/search/users?q=<query>&page=1&limit=10`** (`requireAuth`):
  - Filter: `{ _id: { $ne: currentUserId }, $or: [{ username: regex }, { name: regex }] }`
  - Returns `{ success: true, data: { query, users: [{ _id, name, username, profileImage: { url }, followersCount, followingCount, isFollowing }], pagination: { page, limit, hasMore } } }`.
  - Never returns `password`, `email`, `profileImage.publicId`, or raw `followers[]`/`following[]`.
- **`GET /api/search/posts?q=<query>&page=1&limit=10`** (`requireAuth`):
  - Filter: `{ content: { $type: 'string', $ne: '', $regex: regex } }` (image-only posts never match).
  - Returns `{ success: true, data: { query, posts: [{ _id, content, image: { url }, author, likeCount, isLiked, commentCount, createdAt }], pagination: { page, limit, hasMore } } }`.
  - Reuses `serializeFeedPost`; never returns raw `likes[]`, `comments[]`, `publicId`, `email`, or `password`.

---

## 4. Index Analysis & Performance Limitations

- **Zero new indexes added** in Phase 15.
- **Why no `$text` index:** MongoDB `$text` indexes match whole stemmed tokens and fail partial-substring searches (e.g., `"div"` does not match `"divyanshu"`).
- **Known limitation:** Unanchored case-insensitive regex queries (`/$escaped/i`) cannot use standard B-tree prefix scans and degrade to collection scans on very large datasets. This is acceptable for internship-scale collections when bounded by `limit <= 20` and `maxQueryLength <= 100`. For high-scale production workloads, **MongoDB Atlas Search** (Lucene-backed) is the recommended upgrade path.
