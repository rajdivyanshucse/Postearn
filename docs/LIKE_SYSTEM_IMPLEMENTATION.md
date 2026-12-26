# Postearn — Like & Unlike System Implementation (Phase 11)

> **Scope:** Idempotent, atomic post like/unlike APIs (`POST /api/posts/:postId/like`, `DELETE /api/posts/:postId/like`), feed `likeCount` + `isLiked` integration, and single-source-of-truth optimistic UI with rollback.  
> **Deferred Scope:** Comments, follow/unfollow, search, discovery, notifications, and stories/reels are deferred to later phases.  
> **Database Constraint:** Strictly **two** collections (`users`, `posts`). Existing `Post.likes` (`[ObjectId]`) reused with **no schema changes** and **no Like model**.

---

## 1. File Map

### Backend
- `backend/src/utils/postValidators.js` — `validatePostIdParam` (validates `ObjectId` → `400 INVALID_ID`)
- `backend/src/services/postService.js` — `computeLikeMeta`, `setPostLikeState` (atomic `findOneAndUpdate` with `$addToSet` / `$pull`), updated `serializeFeedPost` & `serializeCreatedPost` (exposing `likeCount` & `isLiked`, omitting raw `likes[]`)
- `backend/src/controllers/postController.js` — `likePost`, `unlikePost`, updated `listPosts` passing `currentUserId: req.userId`
- `backend/src/routes/postRoutes.js` — mounts `POST /:postId/like` & `DELETE /:postId/like` with `validateOrigin`, `verifyCsrfToken`, `requireAuth`

### Frontend
- `frontend/src/services/postService.js` — `likePostRequest(postId)`, `unlikePostRequest(postId)`
- `frontend/src/pages/FeedPage.jsx` — single source of truth for `posts`, `pendingLikeIds`, `likeErrors`, and `handleToggleLike(postId)` (optimistic update, per-post pending lock, server reconciliation, rollback on error)
- `frontend/src/components/posts/PostList.jsx` — forwards like props to `PostCard`
- `frontend/src/components/posts/PostCard.jsx` & `PostCard.module.css` — stateless/controlled Heart Like button (`aria-pressed`, rose `#E11D48` active state, `44px` mobile hit area, inline error message)

---

## 2. Atomic Database Operations & Concurrency Safety

- **Like (`POST`):** `Post.findOneAndUpdate({ _id: postId }, { $addToSet: { likes: userObjectId } }, { returnDocument: 'after', projection: { _id: 1, likes: 1 } }).lean()`
- **Unlike (`DELETE`):** `Post.findOneAndUpdate({ _id: postId }, { $pull: { likes: userObjectId } }, { returnDocument: 'after', projection: { _id: 1, likes: 1 } }).lean()`
- **Why atomic:** Avoids unsafe read-modify-save races. Concurrent like requests from the same user produce at most one `ObjectId` entry; repeated unlikes never produce negative counts or errors.
- **No raw array exposure:** Neither `GET /api/posts`, `POST /api/posts`, nor like/unlike endpoints expose `likes[]`.

---

## 3. State Ownership & Optimistic UI Strategy

- **`FeedPage` owns all like state** inside `posts` (no duplicate `useState` inside `PostCard`).
- On click:
  1. Reject immediately if `pendingLikeRef.current.has(postId)` (prevents duplicate or contradictory simultaneous calls for the same post without blocking other posts).
  2. Snapshot `{ isLiked, likeCount }` for that post.
  3. Immediately update `posts` immutably with toggled `isLiked` and adjusted `likeCount`.
  4. Send `POST /api/posts/:postId/like` or `DELETE /api/posts/:postId/like` (credentialed + `X-CSRF-Token`).
  5. **On `200 OK`:** Reconcile post state with server-returned `{ isLiked, likeCount }`.
  6. **On failure:** Roll back strictly to snapshot `{ isLiked, likeCount }` and show per-post inline error message.
