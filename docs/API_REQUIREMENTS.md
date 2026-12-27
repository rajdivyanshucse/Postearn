# Postearn — REST API Requirements Specification

> **Document Status:** Draft (Phase 1 — Discovery & Requirement Analysis)  
> **Note:** Specifications only — no routes or controllers are implemented in Phase 1.

---

## 1. Global API Conventions

- **Base URL:** `/api` (versioning prefix `/api/v1` optional; recommended `/api` for simplicity or `/api/v1` if confirmed). All endpoints below use `/api`.
- **Content Types:**
  - Standard requests & responses: `application/json`
  - Image upload endpoints (`POST /api/posts`, `PATCH /api/posts/:postId`, `PATCH /api/profiles/me`): `multipart/form-data` (or JSON when no file is attached).
- **Authentication Mechanism:** Signed JWT stored exclusively in an **HttpOnly cookie** (`Secure` in production, `SameSite` policy per [AUTHENTICATION_ARCHITECTURE.md](./AUTHENTICATION_ARCHITECTURE.md)). Never stored in `localStorage` or `sessionStorage`. Frontend uses Axios with `withCredentials: true`, and production uses a same-origin `/api` proxy on Vercel.
- **CORS:** Restricted to explicit allowed origin(s) from `FRONTEND_URL` (never `*`), with `credentials: true` and Origin validation for state-changing requests.

### Standard Response Envelopes

**Success:**
```json
{
  "success": true,
  "message": "Optional human-readable message",
  "data": { }
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "MACHINE_READABLE_CODE",
    "message": "Human-readable error description",
    "details": []
  }
}
```

### Standard Pagination Query Parameters & Metadata
- Query params: `?page=1&limit=10` (`limit` clamped between `1` and `50`).
- Response metadata:
```json
"pagination": {
  "page": 1,
  "limit": 10,
  "total": 42,
  "totalPages": 5,
  "hasMore": true
}
```

### Common Error Codes Across Protected Endpoints
- `400 Bad Request` — Invalid ObjectId format, validation failure, missing required fields.
- `401 Unauthorized` — Missing JWT (`AUTH_REQUIRED`), malformed JWT (`INVALID_TOKEN`), expired JWT (`TOKEN_EXPIRED`).
- `403 Forbidden` — Authenticated user is not authorized to modify/delete another user's resource (`FORBIDDEN`).
- `404 Not Found` — Referenced user, post, or comment does not exist.
- `429 Too Many Requests` — Rate limit exceeded (recommended on auth/write endpoints).
- `500 Internal Server Error` — Unexpected server error (no stack trace in production).
- `503 Service Unavailable` — MongoDB Atlas connection unavailable (`DB_UNAVAILABLE`).

---

## 2. System Health Endpoint

### `GET /api/health`
- **Auth:** Public
- **Purpose:** Render uptime/health check and DB connectivity verification.
- **Expected Response (`200 OK`):**
  ```json
  { "success": true, "data": { "status": "ok", "database": "connected", "uptime": 124.5 } }
  ```
- **Possible Errors:** `503 Service Unavailable` if MongoDB connection is down (`database: "disconnected"`).

---

## 3. Authentication Endpoints

### `GET /api/auth/csrf-token`
- **Auth:** Public
- **Purpose:** Issues a double-submit CSRF cookie (`postearn_csrf`) and returns `{ "csrfToken": "<64-hex>" }` for Axios to attach as `X-CSRF-Token` on all mutating requests.
- **Expected Response (`200 OK`):** `{ "success": true, "data": { "csrfToken": "<64-hex>" } }`

### `POST /api/auth/register`
- **Auth:** Public (`validateOrigin`, `verifyCsrfToken`, `registerLimiter`: `10 / 15m`)
- **Required Headers:** `Origin` (allowlisted), `X-CSRF-Token` (matching `postearn_csrf` cookie)
- **Request Body (`application/json`):**
  ```json
  {
    "name": "Aarav Sharma",
    "username": "aarav_s",
    "email": "aarav@example.com",
    "password": "StrongPassword123"
  }
  ```
- **Expected Response (`201 Created`):** Sets HttpOnly `postearn_token` cookie and rotates `postearn_csrf` cookie (JWT is **never** returned in JSON):
  ```json
  {
    "success": true,
    "message": "Account created successfully.",
    "data": {
      "user": {
        "_id": "660f...",
        "name": "Aarav Sharma",
        "username": "aarav_s",
        "email": "aarav@example.com",
        "bio": "",
        "profileImage": { "url": "" },
        "followersCount": 0,
        "followingCount": 0,
        "createdAt": "2026-12-26T06:00:00.000Z",
        "updatedAt": "2026-12-26T06:00:00.000Z"
      },
      "csrfToken": "<64-hex>"
    }
  }
  ```
- **Possible Errors:** `400 VALIDATION_ERROR`, `403 UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `409 DUPLICATE_EMAIL` / `DUPLICATE_USERNAME`, `429 RATE_LIMIT_EXCEEDED`, `500`.

### `POST /api/auth/login`
- **Auth:** Public (`validateOrigin`, `verifyCsrfToken`, `loginLimiter`: `8 failed / 15m`)
- **Required Headers:** `Origin` (allowlisted), `X-CSRF-Token` (matching `postearn_csrf` cookie)
- **Request Body (`application/json`):** Supports login by email **or** username (`identifier`, `email`, or `username`):
  ```json
  {
    "identifier": "aarav@example.com",
    "password": "StrongPassword123"
  }
  ```
- **Expected Response (`200 OK`):** Sets HttpOnly `postearn_token` cookie, rotates `postearn_csrf` cookie, returns `{ user, csrfToken }` (`password` and JWT never returned in JSON).
- **Possible Errors:** `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS` (generic `"Invalid credentials."`), `403 UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `429 RATE_LIMIT_EXCEEDED`, `500`.

### `GET /api/auth/me`
- **Auth:** Required (`postearn_token` HttpOnly cookie)
- **Expected Response (`200 OK`):** Returns sanitized current authenticated `{ user }`.
- **Possible Errors:** `401 AUTH_REQUIRED` / `TOKEN_EXPIRED` / `INVALID_TOKEN` (stale cookies cleared automatically).

### `POST /api/auth/logout`
- **Auth:** `validateOrigin` + `verifyCsrfToken`
- **Expected Response (`200 OK`):** Clears `postearn_token` using matching cookie attributes, rotates `postearn_csrf`, and returns `{ "success": true, "message": "Logged out successfully.", "data": { "csrfToken": "<64-hex>" } }`.

---

## 4. Users & Discovery Endpoints

### `GET /api/users`
- **Auth:** Required
- **Query Params:**
  - `page` (default `1`)
  - `limit` (default `12`, max `50`)
  - `excludeSelf` (`true` | `false`, default `true`)
  - `excludeFollowed` (`true` | `false`, default `false` — useful for "Who to Follow" widget)
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "users": [
        {
          "_id": "6610...",
          "name": "Priya Verma",
          "username": "priya_v",
          "bio": "Frontend dev",
          "profileImage": { "url": "https://res.cloudinary.com/..." },
          "followersCount": 14,
          "followingCount": 8,
          "isFollowing": false
        }
      ],
      "pagination": { "page": 1, "limit": 12, "total": 25, "totalPages": 3, "hasMore": true }
    }
  }
  ```
- **Possible Errors:** `401`, `400` (invalid pagination query), `500` / `503`.

### `GET /api/users/:id`
- **Auth:** Required
- **Path Params:** `id` (MongoDB `ObjectId`)
- **Expected Response (`200 OK`):** Public user object (excluding `password` and `email`) with `followersCount`, `followingCount`, `postsCount`, `isFollowing`.
- **Possible Errors:** `400` (invalid ObjectId), `401`, `404` (user not found), `500` / `503`.

### `GET /api/users/:id/posts`
- **Auth:** Required
- **Path Params:** `id` (MongoDB `ObjectId`)
- **Query Params:** `page` (default `1`), `limit` (default `10`)
- **Expected Response (`200 OK`):** Paginated list of posts authored by `:id` sorted newest first, formatted identically to `GET /api/posts`.
- **Possible Errors:** `400`, `401`, `404` (user not found), `500` / `503`.

---

## 5. Profiles Endpoints

> Separating `/api/profiles/me` and `/api/profiles/:username` prevents Express route collisions with `/api/users/:id`. Register `/me` before `/:username`.

### `GET /api/profiles/me`
- **Auth:** Required (`postearn_token` HttpOnly cookie)
- **Expected Response (`200 OK`):** Returns the authenticated user's safe profile (same fields as `GET /api/profiles/:username`).
- **Possible Errors:** `401`, `404`, `500`.

### `GET /api/profiles/:username`
- **Auth:** Required (`postearn_token` HttpOnly cookie)
- **Path Params:** `username` (trimmed & lowercased before lookup)
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "_id": "6610...",
        "name": "Priya Verma",
        "username": "priya_v",
        "bio": "Frontend dev",
        "profileImage": { "url": "https://res.cloudinary.com/..." },
        "followersCount": 14,
        "followingCount": 8,
        "isFollowing": true,
        "createdAt": "2026-12-20T10:00:00.000Z"
      }
    }
  }
  ```
  *(Own profile returns `isFollowing: false`. Never returns `password`, `email`, `followers[]`, `following[]`, or `profileImage.publicId`.)*
- **Possible Errors:** `400 INVALID_USERNAME`, `401`, `404 USER_NOT_FOUND`, `500`.

### `PATCH /api/profiles/me`
- **Auth:** Required (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
- **Content-Type:** `application/json` *(Phase 7 scope: avatar/image upload deferred to Phase 9)*
- **Allowed Request Fields (strict allowlist — no mass assignment):**
  - `name` (optional string, 2–60 chars)
  - `username` (optional string, 3–30 chars, `^[a-z0-9_]+$`, reserved words rejected)
  - `bio` (optional string, 0–200 chars)
- **Rejected:** Empty payloads (`400 EMPTY_PROFILE_UPDATE`) and any unsupported/protected fields (`email`, `password`, `followers`, `following`, `profileImage`, `_id`, etc. → `400 UNSUPPORTED_PROFILE_FIELD`).
- **Expected Response (`200 OK`):** `{ "success": true, "message": "Profile updated successfully.", "data": { "user": { ...safeProfile } } }`
- **Possible Errors:** `400`, `401`, `403 UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `404`, `409 DUPLICATE_USERNAME`, `500`.

---

## 6. Posts Endpoints

### `GET /api/posts`
> **Phase 13 Implemented:** Supports server-side filtering (`all` | `text` | `image`) and sorting (`newest` | `oldest` | `popular`) with cursor pagination. Existing `likeCount`, `isLiked`, and `commentCount` are preserved without exposing raw `likes[]` or `comments[]`.
- **Auth:** Required (`requireAuth` — HttpOnly JWT cookie)
- **Query Params:**
  - `limit` (optional positive integer; default `10`, max `20`; invalid returns `400 INVALID_LIMIT`)
  - `sort` (optional enum: `newest` | `oldest` | `popular`; default `newest`; invalid returns `400 INVALID_SORT`)
  - `type` (optional enum: `all` | `text` | `image`; default `all`; invalid returns `400 INVALID_TYPE`; text+image posts appear in both `text` and `image`)
  - `cursor` (optional base64url JSON cursor matching active `sort`; malformed or mismatched returns `400 INVALID_CURSOR`)
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "posts": [
        {
          "_id": "6620...",
          "author": {
            "_id": "660f...",
            "name": "Aarav Sharma",
            "username": "aarav_s",
            "profileImage": { "url": "https://res.cloudinary.com/..." }
          },
          "content": "Excited to share my first Postearn update!",
          "image": { "url": "https://res.cloudinary.com/..." },
          "likeCount": 5,
          "isLiked": true,
          "commentCount": 2,
          "createdAt": "2026-12-26T06:10:00.000Z"
        }
      ],
      "pagination": { "limit": 10, "hasMore": true, "nextCursor": "<base64url>" },
      "filters": { "sort": "newest", "type": "all" }
    }
  }
  ```
  *(Never returns `password`, `email`, `followers`, `following`, `likes[]`, `comments[]`, `image.publicId`, or `profileImage.publicId`.)*
- **Possible Errors:** `400 INVALID_LIMIT` / `INVALID_SORT` / `INVALID_TYPE` / `INVALID_CURSOR`, `401 AUTH_REQUIRED`, `500`.

### `GET /api/posts/:postId`
> **Phase 16 Implemented:** Single-post read route backing shareable `/posts/:postId` URLs. Never exposes raw `likes[]`, `comments[]`, `publicId`, `email`, or `password`.
- **Auth:** Required (`requireAuth`)
- **Path Params:** `postId` (`ObjectId`)
- **Expected Response (`200 OK`):** `{ "success": true, "data": { "post": { _id, content, image: { url }, author, likeCount, isLiked, commentCount, createdAt } } }`
- **Possible Errors:** `400 INVALID_ID`, `401 AUTH_REQUIRED`, `404 POST_NOT_FOUND`, `500`.

### `POST /api/posts`
> **Phase 9 Implementation Note:** Supports **text-only** (`application/json`), **image-only** (`multipart/form-data`), and **text + image** (`multipart/form-data`) posts via server-side Cloudinary upload. Public feed (`GET /api/posts`) is deferred to **Phase 10**.
- **Auth:** Required (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
- **Content-Type:** `application/json` (text-only) **or** `multipart/form-data` (image-only / text + image)
- **Allowed Fields (strict allowlist):**
  - `content` (optional string, trimmed, max `1000` chars; required if no `image`)
  - `image` (optional single file: JPEG, PNG, or WebP, max `5 MB`, validated via magic-byte signature; required if no `content`)
  - Rejects any injected `author`, `userId`, `likes`, `comments`, `imageUrl`, `publicId`, or timestamps (`400 UNSUPPORTED_POST_FIELD`).
- **Examples:**
  - *Text-only (`application/json`):* `{ "content": "Hello Postearn!" }`
  - *Image-only (`multipart/form-data`):* `image=<file>`
  - *Text + Image (`multipart/form-data`):* `content="Photo caption!"`, `image=<file>`
- **Expected Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Post created successfully.",
    "data": {
      "post": {
        "_id": "6611223344556677889900bb",
        "content": "Photo caption!",
        "image": { "url": "https://res.cloudinary.com/<cloud>/image/upload/.../postearn/posts/sample.jpg" },
        "author": {
          "_id": "660f112233445566778899aa",
          "name": "Aarav Sharma",
          "username": "aarav_sharma",
          "profileImage": { "url": "" }
        },
        "likeCount": 0,
        "isLiked": false,
        "commentCount": 0,
        "createdAt": "2026-12-26T07:40:00.000Z"
      }
    }
  }
  ```
  *(For text-only posts, `image.url` is `""`. Internal `publicId` is stored in MongoDB for future cleanup and omitted from public responses. Raw `likes[]` and `comments[]` arrays are omitted in favor of `likeCount`, `isLiked`, and `commentCount`.)*
- **Possible Errors:** `400 VALIDATION_ERROR` / `UNSUPPORTED_POST_FIELD` / `INVALID_UPLOAD`, `401 AUTH_REQUIRED`, `403 UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `413 IMAGE_TOO_LARGE`, `415 UNSUPPORTED_IMAGE_TYPE` / `INVALID_IMAGE_SIGNATURE`, `502 CLOUDINARY_UPLOAD_FAILED`, `503 CLOUDINARY_NOT_CONFIGURED`, `500`.

### `PATCH /api/posts/:postId`
> **Phase 16 Implemented (text-only edit; existing image preserved; image replacement deferred):**
- **Auth:** Required (`validateOrigin`, `verifyCsrfToken`, `requireAuth`, **Owner only**)
- **Content-Type:** `application/json`
- **Path Params:** `postId` (`ObjectId`)
- **Allowed Request Field (strict allowlist):** `{ "content": "Updated text" }` (trimmed, max `1000` chars; rejects any protected/extra field with `400 UNSUPPORTED_POST_FIELD`).
- **Invariant:** Resulting post must have non-empty `content` **or** an existing `image.url`.
- **Expected Response (`200 OK`):** `{ "success": true, "message": "Post updated successfully.", "data": { "post": { ...safeFeedPost } } }`
- **Possible Errors:** `400 INVALID_ID` / `VALIDATION_ERROR` / `UNSUPPORTED_POST_FIELD`, `401 AUTH_REQUIRED`, `403 FORBIDDEN` / `UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `404 POST_NOT_FOUND`, `500`.

### `DELETE /api/posts/:postId`
> **Phase 16 Implemented (DB-first atomic owner-scoped delete + best-effort Cloudinary cleanup):**
- **Auth:** Required (`validateOrigin`, `verifyCsrfToken`, `requireAuth`, **Owner only**)
- **Path Params:** `postId` (`ObjectId`)
- **Expected Response (`200 OK`):** `{ "success": true, "message": "Post deleted successfully.", "data": { "postId": "6620..." } }` *(adds `mediaCleanupPending: true` only if post-delete Cloudinary cleanup fails; never leaks `publicId`)*
- **Possible Errors:** `400 INVALID_ID`, `401 AUTH_REQUIRED`, `403 FORBIDDEN` / `UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `404 POST_NOT_FOUND`, `500`.

---

## 7. Likes Endpoints

Using explicit idempotent `POST` (like) and `DELETE` (unlike) endpoints prevents duplicate likes even if a client retries or double-clicks.

### `POST /api/posts/:postId/like`
> **Phase 11 Implemented:** Idempotent atomic `$addToSet` on `Post.likes`. Never accepts `userId` from request body; never returns raw `likes[]`.
- **Auth:** Required (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
- **Path Params:** `postId` (`ObjectId`)
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": { "postId": "6620...", "isLiked": true, "likeCount": 6 }
  }
  ```
- **Possible Errors:** `400 INVALID_ID`, `401 AUTH_REQUIRED`, `403 UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `404 POST_NOT_FOUND`, `500`.

### `DELETE /api/posts/:postId/like`
> **Phase 11 Implemented:** Idempotent atomic `$pull` on `Post.likes`. Repeating when not liked is a safe no-op returning current count (never negative).
- **Auth:** Required (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
- **Path Params:** `postId` (`ObjectId`)
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": { "postId": "6620...", "isLiked": false, "likeCount": 5 }
  }
  ```
- **Possible Errors:** `400 INVALID_ID`, `401 AUTH_REQUIRED`, `403 UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `404 POST_NOT_FOUND`, `500`.

---

## 8. Comments Endpoints

> **Phase 12 Implemented:** Embedded comments inside `Post.comments[]` with zero schema changes and no Comment collection. **Deletion Policy Override:** Only the **comment author** may delete a comment (`403 FORBIDDEN` for everyone else, including the parent post owner).

### `GET /api/posts/:postId/comments`
- **Auth:** Required (`requireAuth`)
- **Path Params:** `postId` (`ObjectId`)
- **Query Params:** `page` (default `1`, min `1`), `limit` (default `10`, max `20`)
- **Implementation:** Bounded MongoDB `$slice: [skip, limit + 1]` + batched `.populate('comments.author', 'name username profileImage.url')` in chronological order.
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "comments": [
        {
          "_id": "6630...",
          "text": "Awesome post!",
          "author": {
            "_id": "6610...",
            "name": "Priya Verma",
            "username": "priya_v",
            "profileImage": { "url": "https://res.cloudinary.com/..." }
          },
          "createdAt": "2026-12-26T06:15:00.000Z"
        }
      ],
      "pagination": { "page": 1, "limit": 10, "hasMore": false }
    }
  }
  ```
- **Possible Errors:** `400 INVALID_ID` / `INVALID_PAGINATION`, `401 AUTH_REQUIRED`, `404 POST_NOT_FOUND`, `500`.

### `POST /api/posts/:postId/comments`
- **Auth:** Required (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
- **Path Params:** `postId` (`ObjectId`)
- **Request Body (`application/json`, strict allowlist `["text"]`):**
  ```json
  {
    "text": "Awesome post!"
  }
  ```
  - `text` is trimmed; must be a string between `1` and `500` characters. Rejects injected `author`, `userId`, `_id`, or timestamps (`400 UNSUPPORTED_COMMENT_FIELD`).
- **Expected Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Comment added successfully.",
    "data": {
      "comment": {
        "_id": "6630...",
        "text": "Awesome post!",
        "author": { "_id": "660f...", "name": "Aarav Sharma", "username": "aarav_s", "profileImage": { "url": "" } },
        "createdAt": "2026-12-26T06:15:00.000Z"
      },
      "commentCount": 3
    }
  }
  ```
- **Possible Errors:** `400 INVALID_ID` / `VALIDATION_ERROR` / `UNSUPPORTED_COMMENT_FIELD`, `401 AUTH_REQUIRED`, `403 UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `404 POST_NOT_FOUND`, `500`.

### `DELETE /api/posts/:postId/comments/:commentId`
- **Auth:** Required (`validateOrigin`, `verifyCsrfToken`, `requireAuth`, **comment author only**)
- **Path Params:** `postId` (`ObjectId`), `commentId` (`ObjectId`)
- **Implementation:** Atomic conditional `findOneAndUpdate` matching `comments: { $elemMatch: { _id, author } }` with `$pull`; non-owners (including the parent post owner) receive `403 FORBIDDEN`.
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Comment deleted successfully.",
    "data": { "postId": "6620...", "commentId": "6630...", "commentCount": 2 }
  }
  ```
- **Possible Errors:** `400 INVALID_ID`, `401 AUTH_REQUIRED`, `403 FORBIDDEN` / `UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `404 POST_NOT_FOUND` / `COMMENT_NOT_FOUND`, `500`.

---

## 9. Follow / Unfollow Endpoints

> **Phase 14 Implemented:** Updates both `currentUser.following` and `targetUser.followers` inside a MongoDB ACID transaction (with exact compensating rollback strictly for standalone MongoDB instances where `code === 20`). Rejects non-empty request bodies (`400 UNSUPPORTED_FOLLOW_FIELD`).

### `POST /api/users/:userId/follow`
- **Auth:** Required (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
- **Path Params:** `userId` (target user `ObjectId`)
- **Rules:** Rejects self-follow (`400 SELF_FOLLOW_NOT_ALLOWED`), non-empty body (`400 UNSUPPORTED_FOLLOW_FIELD`), invalid ID (`400 INVALID_ID`), and missing target user (`404 USER_NOT_FOUND`). Idempotent via `$addToSet`.
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "User followed successfully.",
    "data": {
      "targetUserId": "6610...",
      "isFollowing": true,
      "followersCount": 15,
      "followingCount": 9
    }
  }
  ```
  *(Where `followersCount` is target user's updated count and `followingCount` is current user's updated count.)*
- **Possible Errors:** `400 INVALID_ID` / `SELF_FOLLOW_NOT_ALLOWED` / `UNSUPPORTED_FOLLOW_FIELD`, `401 AUTH_REQUIRED`, `403 UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `404 USER_NOT_FOUND`, `500`.

### `DELETE /api/users/:userId/follow`
- **Auth:** Required (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
- **Path Params:** `userId` (target user `ObjectId`)
- **Rules:** Same guards as `POST`; idempotent via `$pull`.
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "User unfollowed successfully.",
    "data": {
      "targetUserId": "6610...",
      "isFollowing": false,
      "followersCount": 14,
      "followingCount": 8
    }
  }
  ```
- **Possible Errors:** `400`, `401`, `403`, `404 USER_NOT_FOUND`, `500`.

### `GET /api/users/:userId/followers`
- **Auth:** Required (`requireAuth`)
- **Path Params:** `userId` (`ObjectId`)
- **Query Params:** `page` (default `1`), `limit` (default `10`, max `20`)
- **Implementation:** Bounded `$slice: [skip, limit + 1]` + single batched `User.find({ _id: { $in: pageIds } }).select('name username profileImage.url')`.
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "users": [
        { "_id": "660f...", "name": "Aarav Sharma", "username": "aarav_s", "profileImage": { "url": "" } }
      ],
      "pagination": { "page": 1, "limit": 10, "hasMore": false }
    }
  }
  ```
- **Possible Errors:** `400 INVALID_ID` / `INVALID_PAGE` / `INVALID_LIMIT`, `401 AUTH_REQUIRED`, `404 USER_NOT_FOUND`, `500`.

### `GET /api/users/:userId/following`
- **Auth:** Required (`requireAuth`)
- **Path Params:** `userId` (`ObjectId`)
- **Query Params:** `page` (default `1`), `limit` (default `10`, max `20`)
- **Expected Response (`200 OK`):** Same envelope as `GET /api/users/:userId/followers`.
- **Possible Errors:** `400 INVALID_ID` / `INVALID_PAGE` / `INVALID_LIMIT`, `401 AUTH_REQUIRED`, `404 USER_NOT_FOUND`, `500`.

---

## 10. Search Endpoints

> **Phase 15 Implemented:** Split into `GET /api/search/users` and `GET /api/search/posts` with literal regex escaping (`escapeRegex`), bounded `skip`/`limit + 1` pagination (`limit` default `10`, max `20`), database-side filtering, and safe projections. No `$text` index is used because partial substring matching is required.

### `GET /api/search/users`
- **Auth:** Required (`requireAuth`)
- **Query Params:**
  - `q` (required trimmed string, `1–100` chars; metacharacters escaped literally)
  - `page` (optional positive integer, default `1`)
  - `limit` (optional positive integer, default `10`, max `20`)
- **Behavior:** Case-insensitive match on `username` or `name`; excludes currently authenticated user; computes `followersCount`, `followingCount`, and `isFollowing` relative to `req.userId`.
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "query": "div",
      "users": [
        {
          "_id": "6610...",
          "name": "Divyanshu Raj",
          "username": "div_raj",
          "profileImage": { "url": "" },
          "followersCount": 3,
          "followingCount": 1,
          "isFollowing": false
        }
      ],
      "pagination": { "page": 1, "limit": 10, "hasMore": false }
    }
  }
  ```
- **Possible Errors:** `400 VALIDATION_ERROR` / `INVALID_PAGE` / `INVALID_LIMIT`, `401 AUTH_REQUIRED`, `500`.

### `GET /api/search/posts`
- **Auth:** Required (`requireAuth`)
- **Query Params:** Same `q`, `page`, `limit` rules as `/api/search/users`.
- **Behavior:** Case-insensitive match on non-empty `content` (`image-only` posts never match); reuses `serializeFeedPost` (`likeCount`, `isLiked`, `commentCount`, safe `author`).
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "query": "react",
      "posts": [],
      "pagination": { "page": 1, "limit": 10, "hasMore": false }
    }
  }
  ```
- **Possible Errors:** `400 VALIDATION_ERROR` / `INVALID_PAGE` / `INVALID_LIMIT`, `401 AUTH_REQUIRED`, `500`.

---

## Phase 25 — Direct Messaging Endpoints

All `/api/messages/*` endpoints require `requireAuth`. State-changing endpoints (`POST`, `PATCH`) also enforce `validateOrigin` and `verifyCsrfToken`. `POST .../messages` enforces `messageLimiter` (`30` req/min).

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/messages/unread-count` | Total unread incoming messages across all caller conversations. |
| `GET` | `/api/messages/conversations?limit=30` | List caller conversations sorted by `lastMessageAt` desc with per-conversation `unreadCount`. |
| `POST` | `/api/messages/conversations` | Create or retrieve unique 1-to-1 conversation (`{ recipientId }`). Rejects self-messaging (`400 SELF_MESSAGE_NOT_ALLOWED`). |
| `GET` | `/api/messages/conversations/:conversationId/messages?limit=20&cursor=...` | Cursor-paginated history returned chronologically (`oldest → newest`). Members only (`403 FORBIDDEN`). |
| `POST` | `/api/messages/conversations/:conversationId/messages` | Send text message (`{ text, clientMessageId? }`, `1–2000` chars). Idempotent when `clientMessageId` is reused. Members only (`403`). |
| `PATCH` | `/api/messages/conversations/:conversationId/read` | Atomically mark unread incoming messages as read. Members only (`403`). |
