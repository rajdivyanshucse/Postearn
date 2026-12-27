# Postearn — Acceptance Criteria

> **Document Status:** Draft (Phase 1 — Discovery & Requirement Analysis)  
> All criteria must be objectively verified during testing phases before marking any phase **Complete**.

---

## 1. Feature Acceptance Criteria

### 1.1 Authentication & Sessions (`AC-AUTH`)
- **AC-AUTH-01 (Registration):** Given valid `name`, unique `username`, unique `email`, and `password` (`>= 8` chars), `POST /api/auth/register` returns `201 Created`, creates a document in `users` with a `bcrypt`-hashed password (never plain text), omits `password` from the response, sets a signed JWT in an **HttpOnly cookie** (never stored in `localStorage`/`sessionStorage`), and redirects the user to `/feed`.
- **AC-AUTH-02 (Login):** Given valid credentials, `POST /api/auth/login` returns `200 OK`, sets the HttpOnly JWT cookie, returns sanitized user profile, updates in-memory AuthContext, and loads `/feed`.
- **AC-AUTH-03 (Session Persistence):** Refreshing the browser on any protected route keeps the authenticated user signed in as long as their JWT is valid (`GET /api/auth/me` returns `200`).
- **AC-AUTH-04 (Protected Route Guard):** Visiting `/feed`, `/posts/new`, `/profile/:username`, `/discover`, or `/search` without a valid session redirects immediately to `/login` without flashing private data.
- **AC-AUTH-05 (Logout):** Clicking Logout clears stored authentication state and redirects to `/login`. Subsequent access to protected routes redirects back to `/login`.
- **AC-AUTH-06 (Password Secrecy):** No API endpoint, error message, or log entry ever exposes raw passwords or bcrypt hashes.

### 1.2 Social Feed (`AC-FEED`)
- **AC-FEED-01 (Public Authenticated Feed — Phase 10):** Authenticated users see posts created by all users ordered deterministically newest first (`createdAt: -1, _id: -1`) by default.
- **AC-FEED-02 (Cursor Pagination — Phase 10/13):** Initial request loads at most `10` posts (clamped max `20`). `"Load More"` fetches the next cursor page without duplicates or skips on identical timestamps, hides when `hasMore === false`, and preserves loaded posts on error with inline retry.
- **AC-FEED-03 (Card Data Accuracy — Phase 10/11/12):** Each card displays author avatar/initials, name, `@username`, readable timestamp, text only when present, Cloudinary image only when present, optimistic Like button + `likeCount`, and expandable `CommentsSection` + `commentCount`.
- **AC-FEED-04 (Empty & Error States):** Empty feed displays a friendly prompt with a Create Post CTA. Network/API failures display an error banner with a working Retry action.
- **AC-FEED-05 (Filtering & Sorting — Phase 13):** `FeedToolbar` provides server-side `Show` (`All posts`, `Text posts`, `Image posts`) and `Sort by` (`Newest`, `Oldest`, `Most liked`). Posts with both text and an image appear in both `Text posts` and `Image posts`. Invalid `sort`/`type` or mismatched cursors return `400`. Changing controls resets cursor/pagination, discards stale in-flight responses, and handles newly created posts consistently with the active filter/sort.

### 1.3 Post Creation & Image Upload (`AC-POST`)
- **AC-POST-01 (Text-Only Post — Phase 8):** Submitting trimmed non-empty text (`1–1000` chars) via `POST /api/posts` (with `validateOrigin`, `verifyCsrfToken`, `requireAuth`) creates a post in `posts` (`201 Created`), derives `author` exclusively from `req.userId`, rejects any injected fields (`author`, `userId`, `likes`, `comments`, `image`, timestamps), and displays the returned post in the temporary `"Recently created"` section.
- **AC-POST-02 (Image-Only & Text+Image Post — Phase 9):** Uploading a valid JPEG, PNG, or WebP image (`<= 5 MB`, magic-byte verified server-side) with or without text uploads strictly via backend Cloudinary SDK into `postearn/posts`, persists `{ url, publicId }` in MongoDB, cleans up Cloudinary on DB save failure, omits `publicId` from public responses, and renders the returned image immediately in `"Recently created"`.
- **AC-POST-03 (Double-Submit Prevention):** The Publish button disables immediately on click and remains disabled until the request resolves or fails.

### 1.4 Edit & Delete Post (`AC-MANAGE`)
- **AC-MANAGE-01 (Owner Edit — Phase 16):** Post authors can edit their own post's text via `PATCH /api/posts/:postId` (strict allowlist `['content']`, trimmed `<= 1000` chars, preserves existing image/likes/comments/author). Text-only posts cannot become empty; image posts may clear caption text. Returns `200 OK` and updates feed/search/detail only after server confirmation. *(Image replacement deferred.)*
- **AC-MANAGE-02 (Owner Delete — Phase 16):** Post authors can delete their own post after inline confirmation. DB deletion runs first (`findOneAndDelete` scoped to author), followed by best-effort Cloudinary cleanup (never leaks `publicId`, sets `mediaCleanupPending: true` if cleanup fails, never deletes media if DB delete fails). UI removes post only after server confirmation.
- **AC-MANAGE-03 (Owner UI Visibility & Share — Phase 16):** Accessible `Post actions` menu (`Edit post`, `Delete post`) renders **only** when `author._id === currentUser._id`. `Share` button uses Web Share API with clipboard copy fallback targeting `/posts/:postId`.

### 1.5 Likes & Unlikes (`AC-LIKE`)
- **AC-LIKE-01 (Immediate Like Update — Phase 11):** Clicking Like toggles active visual state (`aria-pressed="true"`) and increments `likeCount` **immediately** in `FeedPage` (single source of truth), persisting `req.userId` atomically via `$addToSet` without exposing raw `likes[]`.
- **AC-LIKE-02 (Immediate Unlike Update — Phase 11):** Clicking Like again toggles inactive state and decrements `likeCount` **immediately**, removing `req.userId` atomically via `$pull`.
- **AC-LIKE-03 (Rollback on Failure — Phase 11):** If `POST`/`DELETE /api/posts/:postId/like` fails, the exact post rolls back to its previous `{ isLiked, likeCount }` snapshot and displays a per-post inline error message.

### 1.6 Comments (`AC-COMMENT`)
- **AC-COMMENT-01 (Add Comment — Phase 12):** Submitting valid trimmed text (`1–500` chars) via `POST /api/posts/:postId/comments` (with `validateOrigin`, `verifyCsrfToken`, `requireAuth`) atomically `$push`es an embedded subdocument inside `Post.comments` with `author` derived strictly from `req.userId`, returns `201 Created`, updates `commentCount`, and inserts the comment immediately into the open `CommentsSection`.
- **AC-COMMENT-02 (Embedded Storage & Bounded Listing — Phase 12):** Comments are stored strictly inside `posts.comments[]` (only `users` and `posts` collections exist). `GET /api/posts` exposes `commentCount` without returning raw `comments[]`, and `GET /api/posts/:postId/comments` uses bounded `$slice` pagination (`default 10`, `max 20`).
- **AC-COMMENT-03 (Delete Comment — Phase 12 Owner-Only Override):** **Only the comment author** may delete a comment (`DELETE /api/posts/:postId/comments/:commentId`, `200 OK` via atomic `$elemMatch` + `$pull`), decrementing `commentCount` and removing the comment immediately after inline confirmation. All other users — **including the parent post owner** — receive `403 Forbidden`, and the UI hides `Delete` on non-owned comments.

### 1.7 Profiles, Follow Graph, Discovery & Search (`AC-SOCIAL`)
- **AC-SOCIAL-01 (View Profile — Phase 7/14):** `/profile/:username` shows avatar (or default initials), name, `@username`, bio, clickable follower/following counts, joined date, `Edit Profile` link **only** on own profile, `Follow`/`Following` button **only** on other users' profiles, and a posts placeholder. Returns `isFollowing` for the authenticated viewer; never exposes `password`, `email`, or raw `followers`/`following` arrays.
- **AC-SOCIAL-02 (Edit Profile):** Users can update own `name`, `username`, and `bio` via strict field allowlist (`PATCH /api/profiles/me`; rejects empty payloads and protected fields like `email`, `password`, `followers`, `following`, `profileImage` with `400`). Changes refresh `AuthContext` immediately and redirect to `/profile/:updatedUsername`. Avatar uploads belong to Phase 9.
- **AC-SOCIAL-03 (Follow / Unfollow — Phase 14):** Clicking `Follow`/`Following` on another user updates both `currentUser.following` and `targetUser.followers` via MongoDB transaction (or exact compensating rollback on standalone MongoDB), returning `200 OK` with updated counts and `isFollowing`. UI updates strictly after server confirmation (no false success on failure) and blocks duplicate clicks while pending. Self-follow/unfollow and non-empty body payloads return `400`.
- **AC-SOCIAL-04 (Followers / Following Lists — Phase 14):** Clicking `Followers`/`Following` opens an accessible `FollowListModal` backed by bounded `$slice` pagination (`GET /api/users/:userId/followers` & `/following`, default `10`, max `20`), safe public fields only, empty/error/retry states, `Load More`, Escape close, and profile navigation.
- **AC-SOCIAL-05 (User Discovery):** `/discover` lists paginated users (excluding current user) with Follow/Following toggles.
- **AC-SOCIAL-06 (Search — Phase 15):** `/search?q=...&tab=people|posts` executes database-side case-insensitive search via `GET /api/search/users` (matches name/username, excludes current user, returns `isFollowing`) and `GET /api/search/posts` (matches non-empty `content`, excludes image-only posts, returns `likeCount`/`isLiked`/`commentCount`). Escapes regex metacharacters literally, validates `1–100` chars, uses bounded pagination (`limit <= 20`), explicit submit (no per-keystroke floods), stale-response race protection, URL persistence, Clear control, and reuses `UserResultCard`/`PostCard`.

### 1.8 Architecture, Responsive UI & Deployment (`AC-SYS`)
- **AC-SYS-01 (Tech Stack Compliance):** Repository contains **zero** TypeScript files, **zero** Tailwind CSS dependencies/classes, and **strictly two** MongoDB collections (`users`, `posts`).
- **AC-SYS-02 (Responsiveness):** All 13 screens render cleanly with no horizontal overflow or clipped interactive controls at `1440px` (desktop), `768px` (tablet), and `375px` (mobile).
- **AC-SYS-03 (404 Handling):** Visiting an unknown route displays the Not Found page with a working navigation button.
- **AC-SYS-04 (Deployment Verification):** Frontend deployed on Vercel, backend deployed on Render, database connected to MongoDB Atlas, `GET /api/health` returns `200 OK` with `database: "connected"`, and CORS allows only approved origins.

---

## 2. Mandatory Edge-Case Acceptance Criteria

| ID | Edge Case | Scenario / Input | Expected Backend Response | Expected Database / Media State | Expected Frontend Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **EC-01** | **Empty post** | User submits post with `content: ""` or whitespace `"   "` and **no** image (or removes both text and image when editing). | `400 Bad Request` (`VALIDATION_ERROR`: post must include text or an image). | No document created or updated; no Cloudinary upload triggered. | Submit blocked/inline error shown; user remains on composer. |
| **EC-02** | **Duplicate email** | User registers with an email already in `users` (including different casing, e.g., `User@Mail.com` vs `user@mail.com`). | `409 Conflict` (`DUPLICATE_EMAIL`). | Existing user document unchanged; still only 1 document with that normalized email. | Error banner displays clear message ("Email is already registered"); form inputs preserved. |
| **EC-03** | **Invalid credentials** | User attempts login with wrong password or unregistered email. | `401 Unauthorized` (`INVALID_CREDENTIALS`: generic `"Invalid email or password"`). | No session created; no password hint leaked. | Shows generic error alert; password field cleared or ready for retry; remains on `/login`. |
| **EC-04** | **Expired JWT** | Authenticated request sent with an expired or tampered JWT token. | `401 Unauthorized` (`TOKEN_EXPIRED` or `INVALID_TOKEN`). | No read/write executed on protected resources. | Frontend clears stored token and user state, redirects to `/login`, shows "Your session has expired. Please log in again." |
| **EC-05** | **Invalid image** | User attempts to upload a non-image file (e.g., `.pdf`, `.exe`, `.svg`), corrupted file, or image `> 5 MB` on post/profile upload. | `415 Unsupported Media Type` (bad MIME/type) or `413 Payload Too Large` (oversized). | Nothing uploaded to Cloudinary; no DB mutation. | Client rejects immediately before upload when detectable, or displays server error while keeping text intact. |
| **EC-06** | **Duplicate likes** | User rapidly double-clicks Like or sends two parallel `POST /api/posts/:postId/like` requests. | Both return `200 OK` idempotently with identical `likesCount` and `hasLiked: true`. | `Post.likes` contains the user's `ObjectId` **at most once** (enforced via `$addToSet`). | UI displays active liked state and exact single-counted increment (`+1`, never `+2`). |
| **EC-07** | **Unauthorized post deletion** | User A attempts `DELETE /api/posts/:postId` (or `PATCH`) for a post authored by User B (via direct API call or URL). | `403 Forbidden` (`FORBIDDEN`). | Post document and Cloudinary image remain completely intact. | UI hides owner controls on others' posts; if reached via API/direct edit URL, shows clear permission error and redirects safely. |
| **EC-08** | **Duplicate comments submission** | User double-clicks Submit on a comment or retries immediately with identical `(postId, author, text)`. | First request returns `201 Created`; duplicate rapid request is blocked by UI in-flight lock and rejected/deduplicated by short-window server guard (`409` or ignored). | Only **one** embedded comment subdocument is stored in `Post.comments`. | Submit button locks while request is pending; comment appears exactly once with accurate `commentsCount`. |
| **EC-09** | **Non-existent users** | Request to `/api/profiles/does_not_exist`, `/api/users/<valid-missing-ObjectId>`, follow/followers/following for deleted user, or malformed ObjectId. | `404 Not Found` (`USER_NOT_FOUND`) for missing user; `400 Bad Request` (`INVALID_ID`) for malformed ObjectId. | No document modified; no partial follow arrays created. | Profile page renders clean "User not found" state with CTA back to Feed or Discover; no crash or blank screen. |
| **EC-10** | **Database connection failure** | MongoDB Atlas is unreachable, connection string is misconfigured, or connection drops during runtime. | `GET /api/health` returns `503 Service Unavailable`; data endpoints fail gracefully with `503` (`DB_UNAVAILABLE`) and no raw connection string/stack trace leaked. | No partial or corrupted state reported as success. | Frontend displays friendly temporary-unavailability message with a Retry button; app never crashes to a white screen. |

---

## 3. Additional Minor Edge Cases to Verify
- Self-follow attempt (`POST /api/users/:myId/follow`) returns `400 Bad Request` and leaves arrays untouched.
- Duplicate username registration or edit (`409 Conflict`, case-insensitive).
- Reserved username attempt (`edit`, `me`, `settings`, `admin`) returns `400 Bad Request`.
- Search query containing regex special characters (e.g., `c++`, `.*`, `[a-z]`) does not crash MongoDB or cause ReDoS.
- Very long text (> `1000` chars post / > `500` chars comment / > `200` chars bio) rejected cleanly with clear feedback.
- Cloudinary outage returns `502` without saving a broken image URL or leaving an empty orphan post.
- Cross-tab / stale-session actions gracefully handle `401` or `404` when a post was deleted in another tab.

---

## 4. Postearn V2 Additions (Phases 21–25)
- **Themes (Phase 21):** 5 complete themes (`light`, `dark`, `midnight`, `emerald`, `sunset`) persist in `localStorage['postearn_theme']`, survive refresh/logout/login, fall back to `light` on invalid/unavailable storage, and pass AA contrast (`>= 4.5:1`).
- **Profile Picture (Phase 22):** `POST/DELETE /api/profiles/me/avatar` validate JPEG/PNG/WebP + magic bytes (`<= 5 MB`), crop to `400×400` in `postearn/profiles`, and perform safe upload → DB update → old-asset cleanup.
- **Account Creation Date (Phase 23):** Profile page displays `Joined DD MMM YYYY` in deterministic UTC using existing `User.createdAt`, hiding cleanly on missing/invalid timestamps.
- **Nested Comment Replies (Phase 24):** One-level embedded `replies` inside `Post.comments` with DB-side aggregation pagination (`default 5`, `max 20`), reply-author-only deletion, and parent comment cascade deletion.
- **Direct Messaging (Phase 25):** Unique 1-to-1 `Conversation` (`participantKey`) and `Message` (`clientMessageId` idempotency, reverse cursor pagination, atomic unread counts), membership-gated (`403`), rate-limited (`30/min`), `5s` visibility-aware polling, mobile back navigation, and five-theme CSS Modules.
