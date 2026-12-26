# Postearn — Post Management Implementation (Phase 16)

> **Scope:** Owner-only post editing (`PATCH /api/posts/:postId`), owner-only post deletion with coordinated DB-first Cloudinary cleanup (`DELETE /api/posts/:postId`), single-post read route (`GET /api/posts/:postId` + `/posts/:postId` frontend page) for shareable links, accessible `Post actions` menu on `PostCard`, inline edit & delete confirmation UI, and Web Share API + copy-link fallback.  
> **Deferred Scope:** Image replacement during edit, reposts, quote posts, and a separate sharing feed are out of scope.  
> **Database Constraint:** Strictly **two** collections (`users`, `posts`), **zero** schema changes, **zero** new indexes.

---

## 1. File Map

### Backend
- `backend/src/services/cloudinaryService.js` — `deleteCloudinaryAsset` now returns `{ ok: true | false, skipped? }` (never throws, never logs secrets, backward-compatible with Phase 9 compensating cleanup).
- `backend/src/utils/postValidators.js` — added `validateEditPostInput` (strict allowlist `['content']`, trims string, enforces `<= 1000` chars, rejects injected `author`, `likes`, `comments`, `image`, `createdAt`, etc. with `400 UNSUPPORTED_POST_FIELD`).
- `backend/src/services/postService.js` — added `getPostById`, `updatePostContent` (ownership check, empty-post invariant preserving existing image, atomic owner-scoped `findOneAndUpdate`), and `deletePostRecord` (ownership check, DB-first atomic `findOneAndDelete`, awaited best-effort Cloudinary cleanup).
- `backend/src/controllers/postController.js` — added `getSinglePost`, `editPost`, `deletePostHandler`, `deletePost`.
- `backend/src/routes/postRoutes.js` — mounts `GET /:postId` (`requireAuth`), `PATCH /:postId` (`validateOrigin`, `verifyCsrfToken`, `requireAuth`), `DELETE /:postId` (`validateOrigin`, `verifyCsrfToken`, `requireAuth`).
- `backend/tests/postManagement.test.js` — 7 isolated HTTP tests covering single post read, owner edit + caption clearing on image posts, unauthorized/missing/invalid/empty/`> 1000`/spoofed edits, owner delete + Cloudinary cleanup, Cloudinary failure safety, and DB delete failure preventing asset deletion.

### Frontend
- `frontend/src/services/postService.js` — added `getPostByIdRequest`, `editPostRequest`, `deletePostRequest`.
- `frontend/src/components/posts/PostCard.jsx` & `PostCard.module.css` — owner-only accessible `Post actions` menu (`aria-haspopup="menu"`, Escape/outside-click close) with `Edit post` and `Delete post`, inline editor (`1000`-char counter, disabled when unchanged/invalid, preserves original on error), inline delete confirmation (duplicate-click lock, preserves post on error), and `Share` button (`navigator.share` → `navigator.clipboard.writeText` fallback).
- `frontend/src/components/posts/PostList.jsx` — forwards `onEditPost` & `onDeletePost`.
- `frontend/src/pages/FeedPage.jsx` & `frontend/src/pages/SearchPage.jsx` — wire `handleEditPost` and `handleDeletePost` with server-confirmed state updates only.
- `frontend/src/pages/PostDetailPage.jsx` & `PostDetailPage.module.css` — protected `/posts/:postId` route so shared post links open cleanly with likes, comments, edit, delete (redirects to `/`), and share.
- `frontend/src/App.jsx` — registers protected `/posts/:postId`.
- `frontend/src/tests/postManagement.test.jsx` — 4 Vitest tests covering owner-only menu visibility, inline edit validation/failure/success, delete confirmation/duplicate lock/failure/success, and Web Share + clipboard fallback + `/posts/:postId` detail view.

---

## 2. Ownership Enforcement & Validation

- **Edit (`PATCH /api/posts/:postId`):**
  - Verifies `post.author.toString() === String(req.userId)` before updating **and** scopes the atomic update query to `{ _id: postId, author: userObjectId }`.
  - Non-owners receive `403 FORBIDDEN`. Missing posts receive `404 POST_NOT_FOUND`.
  - Strict allowlist (`['content']`) rejects any client attempt to alter `author`, `likes`, `comments`, `image`, or timestamps.
  - Existing image is always preserved. Text-only posts cannot be edited to empty/whitespace (`400 VALIDATION_ERROR`); image posts may clear their caption to `""` and remain valid image-only posts.
- **Delete (`DELETE /api/posts/:postId`):**
  - Verifies ownership before deletion **and** executes atomic `Post.findOneAndDelete({ _id: postId, author: userObjectId })`.
  - Non-owners receive `403 FORBIDDEN`. Missing posts receive `404 POST_NOT_FOUND`.

---

## 3. DB-First Deletion & Cloudinary Cleanup Coordination

1. MongoDB deletion executes **first** (`Post.findOneAndDelete`).
2. If MongoDB deletion fails (`500`), Cloudinary is **never** called — preventing orphaned broken image URLs pointing to deleted media.
3. Only after MongoDB deletion succeeds, if `deleted.image.publicId` exists, `deleteImage(publicId)` runs server-side.
4. If Cloudinary cleanup throws or returns `{ ok: false }`, the backend logs a sanitized error message (no credentials, no secrets), **does not** return a misleading failure for a post that IS permanently deleted from MongoDB, and includes `mediaCleanupPending: true` in the `200 OK` payload without ever leaking `publicId`.

---

## 4. Share Limitations

- Share links target `/posts/:postId` (protected route — unauthenticated visitors are redirected to `/login` and returned to `/posts/:postId` after login).
- Uses native Web Share API (`navigator.share`) when available, falling back to `navigator.clipboard.writeText`.
- No reposts, quote posts, public guest previews, or share-count tracking collections are implemented.
