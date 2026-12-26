# Postearn — Post Creation System Implementation (Phase 8)

> **Scope:** Complete **text-post creation** system (`POST /api/posts` + reusable frontend `PostComposer`).  
> **Deferred Scope:** Image uploads & Cloudinary integration belong to **Phase 9**. The public social feed belongs to **Phase 10**.  
> **Database Constraint:** Strictly **two** collections remain (`users`, `posts`). Existing `Post.js` model reused with **no schema changes**.

---

## 1. File Map

### Backend
- `backend/src/utils/postValidators.js` — `MAX_POST_CONTENT_LENGTH` (`1000`), `ALLOWED_CREATE_POST_FIELDS` (`['content']`), `validateCreatePostInput` (strict allowlist rejecting injected fields)
- `backend/src/services/postService.js` — `serializeCreatedPost`, `createTextPost` (persists strictly `{ author, content }`)
- `backend/src/controllers/postController.js` — `createPost` handler deriving author exclusively from `req.userId`
- `backend/src/routes/postRoutes.js` — `POST /api/posts` guarded by `validateOrigin`, `verifyCsrfToken`, `requireAuth`
- `backend/src/app.js` — mounts `/api/posts`

### Frontend
- `frontend/src/utils/postValidation.js` — `MAX_POST_CONTENT_LENGTH` (`1000`), `validatePostContent`
- `frontend/src/services/postService.js` — `createPostRequest({ content })` using shared Axios instance (`withCredentials: true`, automatic `X-CSRF-Token`)
- `frontend/src/components/posts/PostComposer.jsx` & `PostComposer.module.css` — reusable text composer with live counter, validation, loading state, duplicate-submit lock, and draft preservation on error
- `frontend/src/pages/FeedPlaceholder.jsx` & `FeedPlaceholder.module.css` — integrates `PostComposer` and displays actual API-returned posts in a temporary **"Recently created"** section (no fake posts, no `GET /api/posts`)

---

## 2. Backend Endpoint (`POST /api/posts`)

- **Middleware:** `validateOrigin` → `verifyCsrfToken` → `requireAuth` → `createPost`
- **Content-Type:** `application/json`
- **Request Body:**
  ```json
  { "content": "Hello Postearn!" }
  ```
- **Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Post created successfully.",
    "data": {
      "post": {
        "_id": "6611223344556677889900bb",
        "content": "Hello Postearn!",
        "author": {
          "_id": "660f112233445566778899aa",
          "name": "Aarav Sharma",
          "username": "aarav_sharma",
          "profileImage": { "url": "" }
        },
        "likes": [],
        "comments": [],
        "createdAt": "2026-12-26T07:40:00.000Z"
      }
    }
  }
  ```

---

## 3. Validation & Security Measures

- **Author Identity:** Derived exclusively from authenticated `req.userId` (HttpOnly JWT cookie). Any `author` / `userId` in `req.body` is rejected (`400 UNSUPPORTED_POST_FIELD`).
- **No Mass Assignment:** Allowlist permits only `content`; injecting `likes`, `comments`, `image`, `createdAt`, `updatedAt`, `_id`, etc. returns `400 UNSUPPORTED_POST_FIELD`.
- **Content Validation:** Must be a string; trimmed; non-empty (`400 VALIDATION_ERROR`); max `1000` characters (`400 VALIDATION_ERROR`).
- **Safe Output:** Author block includes only `_id`, `name`, `username`, and `profileImage.url` — never `password`, `email`, `publicId`, or raw follow arrays.
- **CSRF & Origin:** Protected by `validateOrigin` and `verifyCsrfToken` (double-submit cookie + `X-CSRF-Token` header via `crypto.timingSafeEqual`).

---

## 4. Frontend Behavior

- Live character counter (`0 / 1000`), amber warning at `>= 900`, error styling above `1000`.
- `Post` button disabled when trimmed text is empty, exceeds `1000` characters, or request is in flight.
- Ref lock (`submittingRef`) prevents duplicate submissions even on rapid double-clicks.
- Clears textarea **only** after a confirmed `201` response; preserves text and displays API/network error on failure with no false success message.
- Displays newly created posts from the **actual API response** in a temporary `"Recently created"` section, ready to be replaced by Phase 10's public feed.
- Styled strictly with CSS Modules + `tokens.css` variables (no Tailwind, no TypeScript).
