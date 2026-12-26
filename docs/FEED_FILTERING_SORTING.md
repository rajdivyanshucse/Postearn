# Postearn — Feed Filtering & Sorting Implementation (Phase 13)

> **Scope:** Server-side filtering (`all` | `text` | `image`) and sorting (`newest` | `oldest` | `popular`) on `GET /api/posts`, deterministic keyset pagination across all modes, clean `FeedToolbar` component, and stale-response race protection in `FeedPage`.  
> **Deferred Scope:** Following-based feed, user discovery, search, hashtags, notifications, and other Phase 14+ features are **not** implemented.  
> **Database Constraint:** Strictly **two** collections (`users`, `posts`), **zero** schema changes, **zero** new indexes.

---

## 1. File Map

### Backend
- `backend/src/utils/postValidators.js` — `DEFAULT_FEED_SORT` (`'newest'`), `DEFAULT_FEED_TYPE` (`'all'`), `ALLOWED_FEED_SORTS`, `ALLOWED_FEED_TYPES`, updated `encodeFeedCursor` / `decodeFeedCursor` (validates `sort` match and `likeCount` for `popular`, accepts legacy Phase 10 cursors without `sort` for `newest`/`oldest`), and updated `validateFeedQuery` (`400 INVALID_SORT`, `INVALID_TYPE`, `INVALID_LIMIT`, `INVALID_CURSOR`).
- `backend/src/services/postService.js` — `buildTypeFilter`, `combineFilters`, extended `getFeedPosts` supporting:
  - `newest` / `oldest`: `Post.find(filter).sort(...).limit(limit + 1).select(...).populate(...).lean()`
  - `popular`: bounded `Post.aggregate` pipeline (`$match` → `$addFields: likeCount` → cursor `$match` → `$sort` → `$limit: limit + 1` → `$project` computing `likeCount`, `isLiked`, `commentCount` without raw arrays) + single-batch `Post.populate` for safe author fields.
  - Echoes applied `filters: { sort, type }` alongside unchanged `pagination: { limit, hasMore, nextCursor }`.
- `backend/src/controllers/postController.js` — passes validated `sort` and `type` from `validateFeedQuery` to `getFeedPosts`.
- `backend/tests/feedFilterSort.test.js` — 8 isolated HTTP tests covering defaults, oldest tie-breaking/pagination, text/image/both filtering, popular sorting/pagination/safe fields, invalid sort/type/cursor rejections, and DB failure handling.

### Frontend
- `frontend/src/services/postService.js` — exports `DEFAULT_FEED_SORT`, `DEFAULT_FEED_TYPE`; `getFeedPostsRequest` sends `{ limit, sort, type, cursor? }`.
- `frontend/src/components/posts/FeedToolbar.jsx` & `FeedToolbar.module.css` — accessible `Show` (`All posts`, `Text posts`, `Image posts`) and `Sort by` (`Newest`, `Oldest`, `Most liked`) `<select>` controls styled with existing CSS tokens (`44px` touch height on mobile).
- `frontend/src/pages/FeedPage.jsx` & `FeedPage.module.css` — single source of truth for `sort`, `type`, `posts`, `nextCursor`, `hasMore`, loading/error states, `feedNotice`, and monotonic `feedRequestIdRef` stale-response guard (covers both initial fetches and Load More pagination).
- `frontend/src/tests/feedFilterSort.test.jsx` — 5 Vitest tests covering defaults/params, sort/type switching + cursor reset + Load More, rapid selector race-condition guard, error/retry/empty states, and non-matching filter handling on post creation.
- `frontend/src/tests/setup.js` — sets Testing Library `asyncUtilTimeout: 3000` to prevent flaky timeouts under parallel CPU load.

---

## 2. Supported Query Parameters (`GET /api/posts`)

| Param | Allowed Values | Default | Error Code on Invalid |
| :--- | :--- | :---: | :--- |
| `limit` | Positive integer (`1`–`20`, clamped above `20`) | `10` | `400 INVALID_LIMIT` |
| `sort` | `newest` \| `oldest` \| `popular` | `newest` | `400 INVALID_SORT` |
| `type` | `all` \| `text` \| `image` | `all` | `400 INVALID_TYPE` |
| `cursor` | Base64url JSON cursor matching active `sort` | `null` | `400 INVALID_CURSOR` |

### Filtering Rules
- **`all`:** `{}` (all posts)
- **`text`:** `{ content: { $type: 'string', $ne: '' } }` (matches text-only **and** text + image posts)
- **`image`:** `{ 'image.url': { $type: 'string', $ne: '' } }` (matches image-only **and** text + image posts)

A post containing **both** text and an image appears under `all`, `text`, **and** `image`.

---

## 3. Sorting, Indexes & Pagination Strategy

| Sort | MongoDB Ordering | Cursor Payload | Index Used |
| :--- | :--- | :--- | :--- |
| `newest` | `{ createdAt: -1, _id: -1 }` | `{ sort: 'newest', createdAt, id }` *(accepts legacy `{ createdAt, id }`)* | Existing `{ createdAt: -1, _id: -1 }` (forward scan, zero sort) |
| `oldest` | `{ createdAt: 1, _id: 1 }` | `{ sort: 'oldest', createdAt, id }` *(accepts legacy `{ createdAt, id }`)* | Existing `{ createdAt: -1, _id: -1 }` (reverse scan, zero sort) |
| `popular` | `{ likeCount: -1, createdAt: -1, _id: -1 }` | `{ sort: 'popular', likeCount, createdAt, id }` | `$match` + `$addFields` + `$sort` + `$limit: limit + 1` in MongoDB (no schema change) |

### Popular Sorting Consistency Trade-Offs (Important)
Because `likes` is an array of `User` ObjectIds (no denormalized `likeCount` column and no third collection):
1. **No full-collection load in Node:** `likeCount` is computed inside MongoDB via `$size: { $ifNull: ['$likes', []] }`, sorted, and bounded with `$limit: limit + 1`. Raw `likes[]` and `comments[]` never leave MongoDB.
2. **Mutable ranking window:** Like counts can change between page 1 and page 2:
   - If a post from page 1 loses likes and drops below the page-1 cursor's `(likeCount, createdAt, _id)`, it **may reappear** on page 2. The frontend deduplicates by `_id` via `mergeUniquePosts`, preventing duplicate cards.
   - If a post from page 2 gains likes and rises above the page-1 cursor, it **may be skipped** until the user reloads or re-selects `Most liked`.
3. **Scale upgrade path:** At very large collection sizes (millions of posts), maintaining an indexed scalar `likeCount` updated atomically with `$inc` alongside `$addToSet`/`$pull` would remove the aggregation sort cost. That schema change was intentionally avoided in Phase 13.

---

## 4. Cursor Mixing Guard & Response Format

- Mixing a cursor generated for one sort order with a different `sort` parameter (e.g., a `newest` cursor passed with `sort=oldest` or `sort=popular`) returns `400 INVALID_CURSOR`.
- `GET /api/posts?sort=popular&type=image&limit=2` returns:
```json
{
  "success": true,
  "data": {
    "posts": [
      {
        "_id": "6600...",
        "content": "Caption",
        "image": { "url": "https://res.cloudinary.com/.../img.jpg" },
        "author": { "_id": "660f...", "name": "Priya Verma", "username": "priya_v", "profileImage": { "url": "" } },
        "likeCount": 5,
        "isLiked": true,
        "commentCount": 1,
        "createdAt": "2026-12-26T08:00:00.000Z"
      }
    ],
    "pagination": {
      "limit": 2,
      "hasMore": true,
      "nextCursor": "<base64url>"
    },
    "filters": {
      "sort": "popular",
      "type": "image"
    }
  }
}
```

---

## 5. Frontend State & Race-Condition Protection

- **`FeedPage`** owns `sort`, `type`, `posts`, `nextCursor`, `hasMore`, loading/error states, `feedNotice`, and `feedRequestIdRef`.
- Selectors remain enabled during loading so users can switch rapidly; `feedRequestIdRef` discards any stale initial or Load More response whose sequence ID no longer matches the latest active request.
- Changing `sort` or `type` clears `posts`, `nextCursor`, `hasMore`, `likeErrors`, `loadMoreError`, and `feedNotice` immediately and triggers a fresh backend request (zero client-side-only filtering).
- Creating a post via `PostComposer`:
  - Matches active `type` + `sort === 'newest'` → immediately prepends at top.
  - Matches active `type` + `sort === 'oldest'`/`'popular'` → appends only when `!hasMore`, otherwise displays an inline confirmation notice.
  - Does not match active `type` (e.g., text-only post while viewing `Image posts`) → keeps list pure and displays an inline notice instructing which filter to switch to.
