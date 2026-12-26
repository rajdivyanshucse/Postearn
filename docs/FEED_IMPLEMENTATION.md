# Postearn — Public Social Feed & Pagination Implementation (Phase 10)

> **Scope:** Authenticated global feed (`GET /api/posts`) with **cursor-based pagination** + modular frontend (`FeedPage`, `PostList`, `PostCard`) integrated with existing `PostComposer`.  
> **Not Included in Phase 10:** Likes/unlikes, comments, follow/unfollow, search, discovery, notifications, stories/reels.  
> **Database Constraint:** Strictly **two** collections (`users`, `posts`).

---

## 1. File Map

### Backend
- `backend/src/models/Post.js` — replaced `{ createdAt: -1 }` with compound `{ createdAt: -1, _id: -1 }` index for deterministic zero-sort cursor scans
- `backend/src/utils/postValidators.js` — `DEFAULT_FEED_LIMIT` (`10`), `MAX_FEED_LIMIT` (`20`), `encodeFeedCursor`, `decodeFeedCursor`, `validateFeedQuery`
- `backend/src/services/postService.js` — `getFeedPosts`, `serializeFeedPost`, safe deleted-author fallback
- `backend/src/controllers/postController.js` — `listPosts` handler
- `backend/src/routes/postRoutes.js` — mounts `GET /api/posts` guarded by `requireAuth`

### Frontend
- `frontend/src/services/postService.js` — `getFeedPostsRequest({ limit, cursor })`
- `frontend/src/components/posts/PostCard.jsx` & `PostCard.module.css` — author avatar/initials fallback, profile link, name, `@username`, timestamp, conditional text body, conditional lazy-loaded image
- `frontend/src/components/posts/PostList.jsx` & `PostList.module.css` — skeleton loading, initial error/retry, empty state, Load More pagination, inline load-more error/retry
- `frontend/src/pages/FeedPage.jsx` & `FeedPage.module.css` — replaces `FeedPlaceholder` on `/`, integrates `PostComposer` (new posts immediately prepend at top without duplicates), deduplicates cursor pages by `_id`, guards duplicate pagination clicks with `loadingMoreRef`
- `frontend/src/App.jsx` — routes `/` to `FeedPage` (still wrapped in `ProtectedRoute`)
- Removed obsolete `FeedPlaceholder.jsx` and `FeedPlaceholder.module.css`

---

## 2. Cursor Pagination Contract (`GET /api/posts`)

- **Auth:** Required (`requireAuth` — HttpOnly JWT cookie).
- **Query Params:**
  - `limit`: optional positive integer; defaults to `10`; clamped to max `20`; non-integer/zero/negative returns `400 INVALID_LIMIT`.
  - `cursor`: optional base64url-encoded JSON `{ createdAt: "<ISO-8601>", id: "<ObjectId>" }`; malformed/invalid cursors return `400 INVALID_CURSOR`.
- **MongoDB Query:**
  - Sort: `{ createdAt: -1, _id: -1 }`
  - Filter (when `cursor` present): `{ $or: [{ createdAt: { $lt: cursor.createdAt } }, { createdAt: cursor.createdAt, _id: { $lt: cursor.id } }] }`
  - Limit: `limit + 1` (detects `hasMore` without a separate `countDocuments()` query)
  - Projection: `_id content image.url author createdAt`
  - Population: `.populate('author', 'name username profileImage.url')` (single `$in` batch query — no N+1)
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "posts": [
      {
        "_id": "6611223344556677889900bb",
        "content": "Caption + photo",
        "image": { "url": "https://res.cloudinary.com/.../sample.jpg" },
        "author": {
          "_id": "660f112233445566778899aa",
          "name": "Priya Verma",
          "username": "priya_v",
          "profileImage": { "url": "" }
        },
        "createdAt": "2026-12-26T08:00:00.000Z"
      }
    ],
    "pagination": {
      "limit": 10,
      "hasMore": true,
      "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTEyLTI2VDA4OjAwOjAwLjAwMFoiLCJpZCI6IjY2MTEyMjMzNDQ1NTY2Nzc4ODk5MDBiYiJ9"
    }
  }
}
```

Never returned: `password`, `email`, `followers`, `following`, `image.publicId`, `profileImage.publicId`.

---

## 3. Index Update Justification

Replaced `postSchema.index({ createdAt: -1 })` with **`postSchema.index({ createdAt: -1, _id: -1 })`** in `backend/src/models/Post.js`:
- Matches the exact sort and `$or` tie-breaker query of cursor pagination so MongoDB avoids in-memory sorting.
- Keeps the exact same number of custom indexes on `posts` (`2` total, zero extra write amplification).
