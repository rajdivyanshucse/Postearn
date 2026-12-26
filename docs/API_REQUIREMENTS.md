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
        "createdAt": "2026-12-20T10:00:00.000Z"
      }
    }
  }
  ```
  *(Never returns `password`, `email`, `followers[]`, `following[]`, or `profileImage.publicId`.)*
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
> **Phase 10 Implementation Note:** Implemented with **cursor-based pagination** (deterministic `{ createdAt: -1, _id: -1 }` order). Likes, comments, and `filter=following` are **not** part of Phase 10.
- **Auth:** Required (`requireAuth` — HttpOnly JWT cookie)
- **Query Params:**
  - `limit` (optional positive integer; default `10`, max `20`; non-integer/`< 1` returns `400 INVALID_LIMIT`)
  - `cursor` (optional base64url JSON `{ createdAt, id }`; invalid returns `400 INVALID_CURSOR`)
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
          "createdAt": "2026-12-26T06:10:00.000Z"
        }
      ],
      "pagination": { "limit": 10, "hasMore": true, "nextCursor": "<base64url>" }
    }
  }
  ```
  *(Never returns `password`, `email`, `followers`, `following`, `image.publicId`, or `profileImage.publicId`.)*
- **Possible Errors:** `400 INVALID_LIMIT` / `INVALID_CURSOR`, `401 AUTH_REQUIRED`, `500`.

### `GET /api/posts/:postId`
- **Auth:** Required
- **Path Params:** `postId` (`ObjectId`)
- **Query Params:** Optional `commentsLimit` (default `20`)
- **Expected Response (`200 OK`):** Single post object (same fields as feed) plus `comments` array populated with each commenter's `{ _id, name, username, profileImage }`.
- **Possible Errors:** `400` (invalid ObjectId), `401`, `404` (post not found), `500` / `503`.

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
        "likes": [],
        "comments": [],
        "createdAt": "2026-12-26T07:40:00.000Z"
      }
    }
  }
  ```
  *(For text-only posts, `image.url` is `""`. Internal `publicId` is stored in MongoDB for future cleanup and omitted from public responses.)*
- **Possible Errors:** `400 VALIDATION_ERROR` / `UNSUPPORTED_POST_FIELD` / `INVALID_UPLOAD`, `401 AUTH_REQUIRED`, `403 UNTRUSTED_ORIGIN` / `INVALID_CSRF_TOKEN`, `413 IMAGE_TOO_LARGE`, `415 UNSUPPORTED_IMAGE_TYPE` / `INVALID_IMAGE_SIGNATURE`, `502 CLOUDINARY_UPLOAD_FAILED`, `503 CLOUDINARY_NOT_CONFIGURED`, `500`.

### `PATCH /api/posts/:postId`
- **Auth:** Required (**Owner only**)
- **Content-Type:** `multipart/form-data` (or `application/json`)
- **Path Params:** `postId` (`ObjectId`)
- **Request Fields:**
  - `content` (optional string, max `1000` chars)
  - `image` (optional replacement file: JPEG/PNG/WebP, max `5 MB`)
  - `removeImage` (optional `"true"` to clear existing image)
  - *Invariant:* Resulting post must still have non-empty `content` OR an `image`.
- **Expected Response (`200 OK`):** Updated post object.
- **Possible Errors:** `400` (invalid ID, empty resulting post, validation error), `401`, `403` (not post author), `404` (post not found), `413`, `415`, `502` (Cloudinary error), `500` / `503`.

### `DELETE /api/posts/:postId`
- **Auth:** Required (**Owner only**)
- **Path Params:** `postId` (`ObjectId`)
- **Expected Response (`200 OK`):** `{ "success": true, "message": "Post deleted successfully", "data": { "postId": "6620..." } }`
- **Side Effect:** Deletes associated Cloudinary image (best-effort) using stored `publicId`.
- **Possible Errors:** `400` (invalid ID), `401`, `403` (not post author), `404` (post not found), `500` / `503`.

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

### `GET /api/posts/:postId/comments`
- **Auth:** Required
- **Path Params:** `postId` (`ObjectId`)
- **Query Params:** `page` (default `1`), `limit` (default `20`, max `50`)
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "comments": [
        {
          "_id": "6630...",
          "author": {
            "_id": "6610...",
            "name": "Priya Verma",
            "username": "priya_v",
            "profileImage": { "url": "https://res.cloudinary.com/..." }
          },
          "text": "Awesome post!",
          "isOwner": false,
          "createdAt": "2026-12-26T06:15:00.000Z"
        }
      ],
      "pagination": { "page": 1, "limit": 20, "total": 2, "totalPages": 1, "hasMore": false }
    }
  }
  ```
- **Possible Errors:** `400`, `401`, `404` (post not found), `500` / `503`.

### `POST /api/posts/:postId/comments`
- **Auth:** Required
- **Path Params:** `postId` (`ObjectId`)
- **Request Body (`application/json`):**
  ```json
  {
    "text": "Awesome post!",
    "clientRequestId": "optional-uuid-for-idempotency"
  }
  ```
  *(Note: Duplicate rapid submissions are guarded by frontend in-flight lock + optional server-side short-window check against identical `(postId, author, text)` within a few seconds without requiring a third MongoDB collection.)*
- **Expected Response (`201 Created`):**
  ```json
  {
    "success": true,
    "message": "Comment added",
    "data": {
      "comment": {
        "_id": "6630...",
        "author": { "_id": "660f...", "name": "Aarav Sharma", "username": "aarav_s", "profileImage": { "url": "" } },
        "text": "Awesome post!",
        "isOwner": true,
        "createdAt": "2026-12-26T06:15:00.000Z"
      },
      "commentsCount": 3
    }
  }
  ```
- **Possible Errors:** `400` (empty/whitespace text, > 500 chars, invalid postId), `401`, `404` (post not found), `409` (duplicate rapid submission rejected if guard triggers), `500` / `503`.

### `DELETE /api/posts/:postId/comments/:commentId`
- **Auth:** Required (**Comment author** OR **parent post owner**)
- **Path Params:** `postId` (`ObjectId`), `commentId` (`ObjectId`)
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Comment deleted",
    "data": { "postId": "6620...", "commentId": "6630...", "commentsCount": 2 }
  }
  ```
- **Possible Errors:** `400` (invalid IDs), `401`, `403` (not authorized to delete this comment), `404` (post or comment not found), `500` / `503`.

---

## 9. Follow / Unfollow Endpoints

### `POST /api/users/:id/follow`
- **Auth:** Required
- **Path Params:** `id` (target user `ObjectId`)
- **Implementation Rule:** Reject if `id === req.user.id` (`400 SELF_FOLLOW_NOT_ALLOWED`). Use MongoDB transaction with `$addToSet` on both `currentUser.following` and `targetUser.followers`.
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "targetUserId": "6610...",
      "isFollowing": true,
      "followersCount": 15,
      "followingCount": 9
    }
  }
  ```
  *(Where `followersCount` is target user's updated count and `followingCount` is current user's updated count.)*
- **Possible Errors:** `400` (invalid ID or self-follow), `401`, `404` (target user not found), `500` / `503`.

### `DELETE /api/users/:id/follow`
- **Auth:** Required
- **Path Params:** `id` (target user `ObjectId`)
- **Implementation Rule:** Reject if `id === req.user.id` (`400`). Use MongoDB transaction with `$pull` on both `currentUser.following` and `targetUser.followers`.
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "targetUserId": "6610...",
      "isFollowing": false,
      "followersCount": 14,
      "followingCount": 8
    }
  }
  ```
- **Possible Errors:** `400`, `401`, `404` (target user not found), `500` / `503`.

### `GET /api/users/:id/followers`
- **Auth:** Required
- **Path Params:** `id` (`ObjectId`)
- **Query Params:** `page` (default `1`), `limit` (default `20`, max `50`)
- **Expected Response (`200 OK`):** Paginated list of follower user cards (`_id`, `name`, `username`, `bio`, `profileImage`, `isFollowing`).
- **Possible Errors:** `400`, `401`, `404` (user not found), `500` / `503`.

### `GET /api/users/:id/following`
- **Auth:** Required
- **Path Params:** `id` (`ObjectId`)
- **Query Params:** `page` (default `1`), `limit` (default `20`, max `50`)
- **Expected Response (`200 OK`):** Paginated list of followed user cards (`_id`, `name`, `username`, `bio`, `profileImage`, `isFollowing`).
- **Possible Errors:** `400`, `401`, `404` (user not found), `500` / `503`.

---

## 10. Search Endpoint

### `GET /api/search`
- **Auth:** Required
- **Query Params:**
  - `q` (required non-empty trimmed string, min `1`, max `100` chars; regex metacharacters escaped server-side)
  - `type` (`all` | `users` | `posts`, default `all`)
  - `page` (default `1`)
  - `limit` (default `10`, max `30`)
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "query": "react",
      "type": "all",
      "users": [],
      "posts": [],
      "pagination": { "page": 1, "limit": 10, "totalUsers": 2, "totalPosts": 5, "hasMoreUsers": false, "hasMorePosts": false }
    }
  }
  ```
- **Possible Errors:** `400` (missing/empty or overly long `q`, invalid `type`), `401`, `500` / `503`.
