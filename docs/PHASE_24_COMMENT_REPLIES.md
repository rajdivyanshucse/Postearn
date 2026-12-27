# Postearn V2 — Phase 24: Nested Comment Replies

> **Scope:** One-level nested comment replies embedded inside existing `Post.comments` documents in the `posts` collection. Zero new models, zero new collections, full integration with the five-theme system and `CommentAvatar`.

---

## 1. Embedded Schema Design

Added `replySchema` inside `backend/src/models/Post.js` as a `replies` subdocument array on `commentSchema`:

```js
const replySchema = new Schema(
  {
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reply author is required.'],
    },
    text: {
      type: String,
      required: [true, 'Reply text is required.'],
      trim: true,
      minlength: [1, 'Reply text cannot be empty.'],
      maxlength: [500, 'Reply text must be at most 500 characters long.'],
    },
  },
  { _id: true, timestamps: true }
);
```

- **Strictly one-level:** `replySchema` does **not** contain a `replies` field.
- **Strictly two collections:** `users` and `posts`. Zero new models or collections.

## 2. Backward Compatibility / Migration Approach

- **No destructive migration required.**
- Existing comments in `posts` without a `replies` field automatically evaluate to `[]` (`replyCount: 0`, `hasMoreReplies: false`) via `Array.isArray(comment.replies)` in `serializeComment()` and `$ifNull: ['$comments.replies', []]` inside the `getCommentReplies` MongoDB aggregation pipeline.

---

## 3. API Endpoints

Registered under `/api/posts` in `backend/src/routes/postRoutes.js`:

| Method | Path | Middleware | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/posts/:postId/comments/:commentId/replies?page=1&limit=5` | `requireAuth` | Fetch paginated replies sorted deterministically by `(createdAt, _id)` ascending. |
| `POST` | `/api/posts/:postId/comments/:commentId/replies` | `validateOrigin` → `verifyCsrfToken` → `requireAuth` | Atomically append a one-level reply (`$push` on `comments.$.replies`). |
| `DELETE` | `/api/posts/:postId/comments/:commentId/replies/:replyId` | `validateOrigin` → `verifyCsrfToken` → `requireAuth` | Atomically remove the caller's own reply (`$pull` on `comments.$.replies`). |

### Comment Retrieval Compatibility

- `GET /api/posts/:postId/comments` preserves existing comment pagination and adds:
  - `replyCount` (exact count of embedded replies)
  - `hasMoreReplies` (`boolean`)
- Unbounded nested reply arrays are **never** returned on `GET /api/posts/:postId/comments`. Replies load paginated on demand via `GET .../replies`.

---

## 4. Authorization Rules

- **Create reply:** Authenticated users only (`req.userId` is always the reply author; client-supplied `author`/`replies`/extra fields are rejected with `400 UNSUPPORTED_REPLY_FIELD`).
- **Delete reply:** **Reply author ONLY** (`403 FORBIDDEN` for all other users, including the **post owner** and the **parent comment author**).
- **Delete parent comment:** Unchanged Phase 12 rule — parent comment author only. Atomic `$pull` on `comments` removes the parent comment **and all its embedded replies** together.
- **Deleting a reply** never deletes its parent comment.

---

## 5. Pagination Strategy

- Default page size: **`5`**, maximum: **`20`**, max page: **`1000`**.
- Executed **database-side** via MongoDB aggregation (`$match` → `$filter` parent comment → `$size` exact `replyCount` → `$sortArray` by `{ createdAt: 1, _id: 1 }` → `$slice: [skip, limit + 1]`).
- Safe single-batch `User.populate` hydrates only the returned page's `author` fields (`name`, `username`, `profileImage.url` — never `password`, `email`, or `publicId`).

---

## 6. Frontend UI & Behavior

Extended `frontend/src/components/posts/CommentsSection.jsx` & `CommentsSection.module.css` (with API helpers in `frontend/src/services/postService.js`):

- **Zero global state churn:** reply threads are managed locally inside `CommentsSection`, so replies automatically work across `FeedPage`, `SearchPage`, `Profile`, and `PostDetailPage`.
- Each parent comment displays:
  - `Reply` button opening an inline reply composer (`Replying to @<username>`, 500-char counter, `Cancel` / `Reply` buttons, duplicate-submit lock, draft preserved on failure).
  - Expand/collapse toggle (`View N reply/replies` / `Hide replies`) with `aria-expanded`.
- Nested replies branch features:
  - Subtle vertical guide line (`border-left: 2px solid var(--color-border-strong)`) with responsive indentation (tighter on mobile `<= 767px` to prevent horizontal overflow at `360px` and `390px`).
  - Reused `CommentAvatar` (small `24px` variant with `onError` initials fallback).
  - Author link, `@username`, timestamp, plain-text body, and reply-author-only `Delete` with inline `Confirm` / `Cancel`.
  - Loading, empty, error/retry, and `Load more replies` states + stale-request sequence guard (`replyRequestSeqRef`) and unmount guard.
- **Theme & Mobile:** Semantic CSS variables only (automated scan verified **0 hardcoded colors** outside `tokens.css`); `16px` mobile reply textarea and `44px` minimum touch targets on mobile controls.

---

## 7. Security Measures

- `validateOrigin` + double-submit `verifyCsrfToken` + `requireAuth` on `POST` and `DELETE`.
- Strict ObjectId validation (`postId`, `commentId`, `replyId`).
- Strict body allowlist `['text']` (trimmed `1–500` chars; rejects empty, non-string, oversized, and protected fields).
- Atomic MongoDB `$push` / `$pull` with `$elemMatch` ownership checks.
- Safe author projections only — no `password`, `email`, `publicId`, or raw arrays exposed.

---

## 8. Test & Build Results

### Automated Mocked / Isolated HTTP Tests

- **Backend (`npm test`):** **129 / 129 passed** (16 suites, `0` failed, `15.03s`) — includes **8 new tests** in `backend/tests/reply.test.js` covering:
  - Strictly two models + one-level `replySchema`
  - Legacy comments without `replies` field
  - Reply creation & safe author serialization
  - Invalid ObjectIds, missing post/comment/reply, invalid text, unexpected fields
  - Auth, CSRF, and untrusted Origin enforcement
  - Reply-author-only delete (`403` for post owner and parent comment author)
  - Parent comment deletion cascading embedded replies
  - Deterministic pagination (`default 5`) and concurrent atomic creates
- **Frontend (`npm test -- --run`):** **86 / 86 passed** (14 files, `0` failed, `38.22s`) — includes **3 new tests** in `frontend/src/tests/reply.test.jsx` covering form open/close, validation, draft preservation on failure, submit + count update, expand/collapse, error/retry, `Load more replies`, author-only delete confirmation, and all 5 themes.
- **Production build (`npm run build`):** **Succeeded** in `5.32s` (`153` modules, `dist/index.html 0.92 kB`, `dist/assets/index-CyTEHs6Q.css 77.52 kB`, `dist/assets/index-Drh3m4e-.js 444.97 kB`).

### Live MongoDB Atlas Status

- **Not executed live for Phase 24 endpoints in this session** — backend tests ran against isolated HTTP harnesses mirroring the Mongoose aggregation/update contracts. Live Atlas verification (including MongoDB 5.2+ `$sortArray` aggregation support — supported natively on Atlas M0+ clusters running MongoDB 6+/7+/8+) should be confirmed after deploying to Render.

---

## 9. Known Limitations

- Requires MongoDB `>= 5.2` for `$sortArray` inside the `getCommentReplies` aggregation pipeline (standard on current MongoDB Atlas clusters).
- Embedded replies are suitable for typical internship-scale threads; extremely high-volume viral threads (thousands of replies per single comment) would eventually warrant moving replies out of the `Post` document in a future architecture beyond the two-collection constraint.
- Live browser visual QA across `360px`–`1440px` and Render/Vercel deployment remain pending owner review.
