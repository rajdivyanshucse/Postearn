# Postearn — Comments System Implementation (Phase 12)

> **Scope:** Embedded post comments APIs (`GET /api/posts/:postId/comments`, `POST /api/posts/:postId/comments`, `DELETE /api/posts/:postId/comments/:commentId`), `commentCount` integration on `GET /api/posts` and `POST /api/posts`, and inline expandable comments UI on `PostCard`.  
> **Deferred Scope:** Comment editing, nested replies, comment likes, notifications, follow/unfollow, search, discovery, and stories/reels are out of scope.  
> **Database Constraint:** Strictly **two** collections (`users`, `posts`). Existing embedded `Post.comments` subdocument array (`_id`, `author`, `text`, `timestamps: true`) is reused with **zero schema changes** and **no Comment model**.

---

## 1. File Map

### Backend
- `backend/src/utils/postValidators.js` — `MAX_COMMENT_LENGTH = 500`, `DEFAULT_COMMENTS_LIMIT = 10`, `MAX_COMMENTS_LIMIT = 20`, `validateCommentIdParam`, `validateCreateCommentInput` (strict allowlist `['text']`, trims whitespace, rejects empty/non-string/`> 500` chars and injected fields with `UNSUPPORTED_COMMENT_FIELD`), `validateCommentsQuery` (`page >= 1`, `limit` default `10` / max `20`).
- `backend/src/services/postService.js` — `serializeComment`, `getPostComments` (bounded `$slice: [skip, limit + 1]` + batched `.populate('comments.author', 'name username profileImage.url')`), `addPostComment` (atomic `$push`), `deletePostComment` (atomic `$elemMatch` + `$pull`), updated `serializeFeedPost` (`commentCount`, omits raw `comments[]`), `serializeCreatedPost` (`commentCount: 0`, omits raw `comments[]`), and `getFeedPosts` projection (`_id content image.url author likes comments._id createdAt`).
- `backend/src/controllers/postController.js` — `listComments`, `addComment`, `removeComment`.
- `backend/src/routes/postRoutes.js` — mounts:
  - `GET /api/posts/:postId/comments` (`requireAuth`)
  - `POST /api/posts/:postId/comments` (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
  - `DELETE /api/posts/:postId/comments/:commentId` (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
- `backend/tests/comment.test.js` — 7 isolated HTTP tests covering add/trim/safe fields, validation/injection, `400`/`404`, comment-author-only deletion (`403` for post owner), bounded chronological pagination + feed `commentCount`, CSRF/Origin enforcement, and DB failure handling.

### Frontend
- `frontend/src/services/postService.js` — `DEFAULT_COMMENTS_LIMIT = 10`, `getCommentsRequest`, `addCommentRequest`, `deleteCommentRequest`.
- `frontend/src/pages/FeedPage.jsx` — single source of truth for `commentsByPost` map, `fetchingCommentsRef` duplicate-fetch lock, `commentCount` tracking across `handlePostCreated`, `fetchCommentsPage`, `handleToggleComments`, `handleRetryComments`, `handleLoadMoreComments`, `handleAddComment`, and `handleDeleteComment`.
- `frontend/src/components/posts/PostList.jsx` — forwards `currentUserId`, `commentsByPost`, and comment handler callbacks to `PostCard`.
- `frontend/src/components/posts/PostCard.jsx` & `PostCard.module.css` — `CommentIcon`, accessible `Comments (N)` button (`aria-expanded`), and renders `CommentsSection` when `commentState?.isOpen`.
- `frontend/src/components/posts/CommentsSection.jsx` & `CommentsSection.module.css` — controlled comment thread UI with draft input (`max 500`, live counter, `submittingRef` duplicate-submit lock, draft preserved on error / cleared on success), plain-text rendering, inline `Delete` → `Confirm`/`Cancel` strictly when `comment.author._id === currentUserId`, Load More comments button, and loading/empty/error/retry states.
- `frontend/src/tests/comments.test.jsx` — 4 Vitest tests covering toggle/fetch-once/owner-only Delete, empty/error/retry, counter/length/draft-preservation/duplicate-submit/immediate-insert, and inline delete confirmation/cancel/failure/success.

---

## 2. Authorization Policy Override (Deletion Rule)

> **Important:** Earlier Phase 1–3 planning documents permitted either the comment author **or** the parent post owner to delete a comment. **Phase 12 explicitly overrides this:**
> - **Only the comment author** (`comment.author === req.userId`) may delete a comment.
> - Attempts by any other authenticated user — **including the parent post owner** — return `403 FORBIDDEN` and leave `Post.comments` untouched.
> - On the frontend, the `Delete` button is rendered **only** when `comment.author._id === currentUserId`.

---

## 3. Atomic Database Operations & Bounded Pagination

- **Add comment (`POST`):** Pre-generates `_id` and `createdAt`/`updatedAt`, then performs `Post.findOneAndUpdate({ _id: postId }, { $push: { comments: newComment } }, { returnDocument: 'after', projection: { _id: 1, 'comments._id': 1 } }).lean()`. Derives `author` exclusively from `req.userId`.
- **Delete comment (`DELETE`):** Performs conditional atomic pull `Post.findOneAndUpdate({ _id: postId, comments: { $elemMatch: { _id: commentId, author: userObjectId } } }, { $pull: { comments: { _id: commentId, author: userObjectId } } }, { returnDocument: 'after', projection: { _id: 1, 'comments._id': 1 } }).lean()`. If `null`, performs a lightweight `findById` projection (`_id comments._id comments.author`) solely to distinguish `404 POST_NOT_FOUND`, `404 COMMENT_NOT_FOUND`, and `403 FORBIDDEN`.
- **List comments (`GET`):** Uses `{ comments: { $slice: [skip, limit + 1] } }` (`limit` default `10`, max `20`) plus batched `.populate('comments.author', 'name username profileImage.url')` to return comments in chronological insertion order without transferring unbounded arrays or causing N+1 queries.
- **Feed integration (`GET /api/posts`):** Projects `comments._id` solely to compute `commentCount`. Raw `comments[]` is **never** returned in `GET /api/posts` or `POST /api/posts`.

---

## 4. API Summary & Examples

### `GET /api/posts/:postId/comments?page=1&limit=10`
- **Auth:** `requireAuth`
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "comments": [
      {
        "_id": "6630...",
        "text": "This is a useful post!",
        "author": {
          "_id": "660f...",
          "name": "Aarav Sharma",
          "username": "aarav_sharma",
          "profileImage": { "url": "" }
        },
        "createdAt": "2026-12-26T10:00:00.000Z"
      }
    ],
    "pagination": { "page": 1, "limit": 10, "hasMore": false }
  }
}
```

### `POST /api/posts/:postId/comments`
- **Auth:** `validateOrigin` + `verifyCsrfToken` + `requireAuth`
- **Request:** `{ "text": "This is a useful post!" }`
- **Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Comment added successfully.",
  "data": {
    "comment": {
      "_id": "6630...",
      "text": "This is a useful post!",
      "author": {
        "_id": "660f...",
        "name": "Aarav Sharma",
        "username": "aarav_sharma",
        "profileImage": { "url": "" }
      },
      "createdAt": "2026-12-26T10:00:00.000Z"
    },
    "commentCount": 1
  }
}
```

### `DELETE /api/posts/:postId/comments/:commentId`
- **Auth:** `validateOrigin` + `verifyCsrfToken` + `requireAuth` (**comment author only**)
- **Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Comment deleted successfully.",
  "data": {
    "postId": "6620...",
    "commentId": "6630...",
    "commentCount": 0
  }
}
```

---

## 5. Frontend State Ownership Strategy

- **`FeedPage` is the single source of truth** for:
  - `posts` (includes `commentCount` synchronized on add/delete and initialized to `0` on newly created posts).
  - `commentsByPost` (keyed by `postId`: `{ isOpen, hasLoaded, items, page, hasMore, isLoading, isLoadingMore, loadError }`).
  - `fetchingCommentsRef` (prevents duplicate concurrent fetch requests per post).
- **Preserve on toggle:** Closing and reopening a post's comments section preserves already loaded `items` without triggering a redundant `GET`.
- **Add/delete isolation:** `CommentsSection` holds only ephemeral UI state (`draft`, `submitting`, `submitError`, `confirmingDeleteId`, `deletingId`, `deleteError`) plus a `submittingRef` synchronous double-submit lock. Comments are rendered strictly as plain JSX text (no `dangerouslySetInnerHTML`).
