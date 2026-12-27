# Postearn — Phase Development Tracker

> **Governance Rule:** **Phase 25** (final planned phase) is complete and verified against automated tests, production build, dependency audits, and code scans, awaiting owner review before committing/pushing/deploying. **No phase may be marked Complete without concrete verification** (reviewed deliverables, passing checks/tests, or verified deployment evidence).

---

## Status Legend

| Status | Meaning |
| :--- | :--- |
| `Complete` | Work finished **and** verified against acceptance criteria/checks. |
| `In Progress` | Active phase currently being executed or awaiting owner review. |
| `Not Started` | Planned future phase; not yet started. |
| `Blocked` | Cannot proceed until a dependency or owner decision is resolved. |

---

## Phase Roadmap (20 Phases)

| Phase | Phase Name | Key Scope & Deliverables | Verification Gate | Status |
| :-: | :--- | :--- | :--- | :---: |
| **1** | **Project Discovery & Requirement Analysis** | Repo inspection, TaskPlanet reference check, 7 specification docs (`PROJECT_REQUIREMENTS`, `SCREEN_INVENTORY`, `USER_FLOWS`, `DATABASE_REQUIREMENTS`, `API_REQUIREMENTS`, `ACCEPTANCE_CRITERIA`, `PHASE_TRACKER`) | Approved by project owner (subject to final document & PDF verification) | **Complete** *(subject to final doc verification)* |
| **2** | **UI/UX Architecture & Design System** | TaskPlanet PDF check, CSS Modules + global CSS tokens, 17 component specs, 13 screen layouts, responsive matrix, design decisions | Approved by project owner (PDF visual check remains provisional if later added) | **Complete** |
| **3** | **Project Architecture & Environment Setup** | `frontend/` (React+Vite JSX, Router, Axios, CSS Modules) & `backend/` (Express, middleware, `/api/health`, Cloudinary config), `.gitignore`, `.env.example`, `README.md`, 4 architecture docs, Phase 1–2 doc updates | Approved by project owner (deps installed, `/api/health` & prod build verified) | **Complete** |
| **4** | **Database Connection & Mongoose Models** | Upgrade `mongoose@9` & `bcrypt@6`, `db.js` connection & fail-safe startup, strictly 2 models (`User`, `Post` with embedded `comments` & `likes`), indexes, `node:test` suite, 3 DB docs | Conditionally approved by owner (live Atlas test pending `MONGODB_URI`) | **Complete** *(conditional — live Atlas pending)* |
| **5** | **Backend Authentication System** | Register, Login (email/username), `/me`, Logout, HttpOnly JWT cookies, `bcrypt` hashing, `validateOrigin` + double-submit CSRF, rate limiting, `authMiddleware`, centralized error handling, auth test suite | Conditionally approved by owner (live Atlas integration pending `MONGODB_URI`) | **Complete** *(conditional — live Atlas pending)* |
| **6** | **Frontend Authentication System** | Login, Signup, `AuthContext`, CSRF Axios interceptor, `ProtectedRoute`, `GuestRoute`, `AuthLayout`, `PasswordInput`, `LoadingScreen`, `FeedPlaceholder`, Vitest suite (13 tests), build & docs | Conditionally approved by owner (manual browser & live Atlas E2E pending) | **Complete** *(conditional — browser/Atlas pending)* |
| **7** | **User Profile Management** | `GET /api/profiles/me`, `GET /api/profiles/:username`, `PATCH /api/profiles/me` (strict allowlist), `Profile` & `EditProfile` pages, backend/frontend tests, docs | Approved by owner (live Atlas & browser QA pending) | **Complete** *(conditional — live Atlas/browser QA pending)* |
| **8** | **Post Creation System (Text Posts)** | `POST /api/posts` (strict allowlist, `req.userId` author, CSRF/Origin), reusable `PostComposer`, temporary `"Recently created"` section on `FeedPlaceholder`, tests & docs | Approved by owner (live Atlas & browser QA pending) | **Complete** *(conditional — live Atlas/browser QA pending)* |
| **9** | **Image Upload & Cloudinary Integration** | `multer` memory storage, JPEG/PNG/WebP magic-byte check (`5 MB`), backend Cloudinary SDK upload + compensating cleanup, text/image/both `POST /api/posts`, `PostComposer` preview/revoke, tests & docs | Approved by owner (real Cloudinary & Atlas E2E pending) | **Complete** *(conditional — Cloudinary/Atlas pending)* |
| **10** | **Public Social Feed & Cursor Pagination** | `GET /api/posts` (cursor pagination, `{ createdAt: -1, _id: -1 }` index), `FeedPage`, `PostList`, `PostCard`, Load More + retry, instant prepend on create, tests & docs | Approved by owner (live Atlas & browser QA pending) | **Complete** *(conditional — Atlas/browser pending)* |
| **11** | **Like & Unlike System** | Atomic `POST/DELETE /api/posts/:postId/like` (`$addToSet`/`$pull`), feed `likeCount`/`isLiked` integration, single-source optimistic UI + rollback in `FeedPage`/`PostCard`, tests & docs | Approved by owner (live Atlas & browser QA pending) | **Complete** *(conditional — Atlas/browser pending)* |
| **12** | **Comments System** | Embedded `GET/POST/DELETE /api/posts/:postId/comments` (comment-author-only delete, atomic `$push`/`$elemMatch`+`$pull`, bounded `$slice`), `commentCount` on feed, inline `CommentsSection` in `PostCard`/`FeedPage`, tests & docs | Approved by owner (live Atlas & browser QA pending) | **Complete** *(conditional — Atlas/browser pending)* |
| **13** | **Feed Filtering & Sorting** | `GET /api/posts` server-side `sort` (`newest`/`oldest`/`popular`) & `type` (`all`/`text`/`image`), keyset pagination & sort-aware cursors, `FeedToolbar`, stale-response race guard in `FeedPage`, tests & docs | Approved by owner (live Atlas & browser QA pending) | **Complete** *(conditional — Atlas/browser pending)* |
| **14** | **Follow / Unfollow System** | Transactional `POST/DELETE /api/users/:userId/follow` (+ exact standalone compensating fallback), bounded `$slice` `followers`/`following` lists, `isFollowing` on `GET /api/profiles/:username`, `Profile` button & `FollowListModal`, tests & docs | Approved by owner (live Atlas transaction test & browser QA pending) | **Complete** *(conditional — Atlas/browser pending)* |
| **15** | **Search & Discovery** | `GET /api/search/users` & `GET /api/search/posts` (escaped literal regex, bounded pagination, safe projections), `/search` page (`People`/`Posts` tabs, `UserResultCard`, reused `PostCard`), header link, tests & docs | Approved by owner (live Atlas & browser QA pending) | **Complete** *(conditional — Atlas/browser pending)* |
| **16** | **Post Management** | Owner-only `PATCH/DELETE /api/posts/:postId` (strict allowlist, DB-first delete + Cloudinary cleanup), `GET /api/posts/:postId` + `/posts/:postId` share target, `PostCard` actions menu/editor/delete confirm/Share button, tests & docs | Approved by owner (live Atlas/Cloudinary & browser QA pending) | **Complete** *(conditional — Atlas/Cloudinary/browser pending)* |
| **17** | **Responsive UI & Interface Polish** | Mobile `44px` hit areas, `16px` mobile inputs/selects, compact `<= 420px` header, `overflow-x: clip`, `overflow-wrap: anywhere`, `PostDetailPage` mobile rules, accessibility & responsive audit docs | Approved by owner (live browser QA pending) | **Complete** *(conditional — browser QA pending)* |
| **18** | **Security & Performance Audit** | Full backend/frontend/dependency/repo audit; prod JWT config code masking, username param length cap, pagination `page <= 1000` cap, `AuthContext` transient error fix, hermetic Cloudinary unit test isolation, audit docs | Approved by owner (live Atlas/browser QA carried into Phase 19) | **Complete** *(conditional — Atlas/browser pending)* |
| **19** | **Integration Testing & Final QA** | Restored `.env.example` templates, verified `.gitignore`, live Cloudinary **6/6 pass**, live Atlas E2E verified in Phase 20 once IP connected, regression suites green, QA reports | 110/110 backend, 61/61 frontend, `vite build` clean, live Atlas & Cloudinary E2E passed | **Complete** *(browser visual QA still manual)* |
| **20** | **Production Deployment & Final Submission** | Live Atlas + Cloudinary E2E passed (`users`/`posts`, indexes, real transactions, PNG/JPEG/WebP upload & delete), added `frontend/vercel.json` with `/api/:path*` Render rewrite, deployed on Render & Vercel, updated `README.md`, `docs/DEPLOYMENT_REPORT.md` | Live Render & Vercel deployed (`200 OK` `/api/health`, `/logo.png`); Render redeploy for `7645e96` pending owner trigger | **Complete** *(conditional — Render redeploy for `7645e96` pending)* |
| **21** | **Multi-Theme System (Postearn V2)** | 5 complete themes (`Light`, `Dark`, `Midnight Blue`, `Emerald`, `Sunset`), `ThemeContext` + `useTheme` + `themes.js`, `ThemeSelector` listbox UI across all screens, FOUC-prevention bootstrap script, zero leftover hardcoded CSS colors, `docs/PHASE_21_THEME_SYSTEM.md` | 110/110 backend, 69/69 frontend, `vite build` clean; Light muted-text contrast resolved in Phase 22 | **Complete** *(browser visual QA manual)* |
| **22** | **Profile Picture Upload & Management (Postearn V2)** | `POST/DELETE /api/profiles/me/avatar`, `postearn/profiles` Cloudinary `400×400` face crop, safe replace/remove cleanup, `EditProfile` photo UI + preview/revoke/confirm, `CommentAvatar` fallback, Light muted contrast fix (`#556275`), `docs/PHASE_22_PROFILE_PICTURE.md` | 121/121 backend, 76/76 frontend, `vite build` clean, live Cloudinary smoke test PASS | **Complete** *(deploy & browser visual QA manual)* |
| **23** | **Account Creation Date / Member Since (Postearn V2)** | Reused existing `User.createdAt` (0 backend changes), `Intl.DateTimeFormat` UTC `DD MMM YYYY` (`Joined 27 Dec 2026`), subtle calendar icon + `<time>`, `docs/PHASE_23_ACCOUNT_CREATION_DATE.md` | 121/121 backend, 83/83 frontend, `vite build` clean | **Complete** *(deploy & browser visual QA manual)* |
| **24** | **Nested Comment Replies (Postearn V2)** | One-level embedded `replies` on `Post.comments` (`replySchema`, 0 new collections), atomic `GET/POST/DELETE .../replies` (DB-side pagination default `5` / max `20`, reply-author-only delete, parent cascade delete), `CommentsSection` thread UI, `docs/PHASE_24_COMMENT_REPLIES.md` | 129/129 backend, 86/86 frontend, `vite build` clean | **Complete** *(deploy & live Atlas `$sortArray` check manual)* |
| **25** | **Direct Messaging & Chat System (Postearn V2)** | `Conversation` (`participantKey` unique) & `Message` (`clientMessageId`, cursor/unread indexes) models, 6 secured `/api/messages` routes (`messageLimiter`), `MessagesPage` + 5 modular chat components (`5s` visibility-aware polling), Profile `Message` button, `DIRECT_MESSAGING_IMPLEMENTATION.md`, `DIRECT_MESSAGING_API_TESTING.md` | 134/134 backend, 90/90 frontend, `vite build` clean, `0` prod audit vulns, `0` hardcoded CSS colors; awaiting owner review | **In Progress** |

---

## Phase 1 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 1 (pending owner verification):**
  - Inspected repository (`C:\projects\Postearn\Postearn`) — confirmed empty Git repo (`main`, no commits yet, remote `origin` configured).
  - Checked repository and parent directory for the 18-screenshot TaskPlanet PDF reference — **not found**; flagged explicitly in docs and final report.
  - Authored all 7 required Phase 1 documents under `docs/`.
- **Pending to close Phase 1:**
  - Final document verification once `reference/taskplanet-social-reference.pdf` is provided.

## Phase 2 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 2 (pending owner verification):**
  - Checked `reference/taskplanet-social-reference.pdf` and parent workspace — **not found**; flagged clearly across all Phase 2 docs with provisional assumptions table.
  - Confirmed styling approach: **CSS Modules + global CSS custom properties** (zero Tailwind, zero TypeScript, zero unnecessary UI frameworks).
  - Authored `docs/DESIGN_SYSTEM.md`, `docs/COMPONENT_SPECIFICATIONS.md`, `docs/SCREEN_LAYOUTS.md`, `docs/RESPONSIVE_DESIGN.md`, and `docs/DESIGN_DECISIONS.md`.
- **Pending to close Phase 2:**
  - Optional visual reconciliation if `reference/taskplanet-social-reference.pdf` is later added.

## Phase 3 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 3 (pending owner verification):**
  - Updated prior Phase 1 & Phase 2 docs with all 7 approved engineering decisions.
  - Scaffolded independent `frontend/` and `backend/` packages following approved structure.
  - Configured `.gitignore`, `.env.example` templates, `README.md`, `docs/PROJECT_ARCHITECTURE.md`, `docs/ENVIRONMENT_SETUP.md`, `docs/AUTHENTICATION_ARCHITECTURE.md`, and `docs/DEPLOYMENT_ARCHITECTURE.md`.
  - Set up Express foundation (`helmet`, explicit `cors`, `cookie-parser`, `express-rate-limit`, centralized error handler, `GET /api/health`) and React/Vite foundation (`react-router-dom`, credentialed Axios instance, global CSS + CSS Modules placeholder shell).
- **Pending to close Phase 3:**
  - Closed / approved by project owner to proceed to Phase 4.

## Phase 4 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 4 (pending owner verification):**
  - Remediated backend advisories: upgraded `mongoose` (`8.24.15` → `9.13.6`, `mongodb` → `7.9.1`) and `bcrypt` (`5.1.1` → `6.0.0`). Production audit (`npm audit --omit=dev`) reduced from 7 vulnerabilities (3 critical, 2 high, 2 moderate) to **0 vulnerabilities**; 2 dev-only moderate findings remain in `nodemon`/`minimatch`.
  - Implemented `backend/src/config/db.js` with connection reuse, fail-safe error handling, sanitized logging, and graceful shutdown wired into `server.js` and `healthRoutes.js`.
  - Implemented strictly 2 models: `backend/src/models/User.js` (`users`) and `backend/src/models/Post.js` (`posts`, embedded comments, empty-post `pre('validate')` rule).
  - Added and passed 21/21 `node:test` tests in `backend/tests/database.test.js`.
  - Authored `docs/DATABASE_SCHEMA.md`, `docs/DATABASE_INDEXES.md`, and `docs/DATABASE_SETUP.md`.
## Phase 5 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 5 (pending owner review & live Atlas verification):**
  - Implemented `appError.js`, `tokenUtils.js`, `cookieUtils.js`, `authValidators.js`, `csrfMiddleware.js`, `authMiddleware.js`, `rateLimitMiddleware.js`, `authService.js`, `authController.js`, and `authRoutes.js`.
  - Upgraded `errorHandler.js` for `11000`, `ValidationError`, `CastError`, and malformed JSON.
  - Updated `app.js` CORS `allowedHeaders` (`X-CSRF-Token`) and mounted `/api/auth`.
  - Verified **37 / 37** unit & isolated HTTP tests (`database.test.js` + `auth.test.js`) and `0` production audit vulnerabilities.
  - Authored `docs/AUTHENTICATION_IMPLEMENTATION.md`; updated `docs/API_REQUIREMENTS.md` and `docs/ENVIRONMENT_SETUP.md`.
## Phase 6 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 6 (pending owner review, manual browser check & live Atlas E2E):**
  - Built `frontend/src/utils/authValidation.js`, updated `frontend/src/services/api.js` (in-memory CSRF + single-retry guard), created `authService.js`, `AuthContext.jsx`, `LoadingScreen.jsx`, `PasswordInput.jsx`, `AuthForm.jsx`, `ProtectedRoute.jsx`, `GuestRoute.jsx`, `AuthLayout.jsx`, `Login.jsx`, `Signup.jsx`, `FeedPlaceholder.jsx`, and updated `App.jsx` & `vite.config.js`.
  - Installed Vitest + jsdom + React Testing Library (`0` vulnerabilities); **13 / 13** tests pass in `frontend/src/tests/auth.test.jsx`.
  - `npm run build` passes cleanly in `5.27s`.
  - Manual browser verification blocked (`DevToolsActivePort` not found — Chrome remote debugging not enabled). Live Atlas E2E blocked (`backend/.env` absent).
  - Authored `docs/FRONTEND_AUTHENTICATION.md` and `docs/PHASE_6_TESTING.md`.
## Phase 7 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 7 (pending owner review, manual browser check & live Atlas E2E):**
  - Implemented backend `profileValidators.js`, `profileService.js`, `profileController.js`, `profileRoutes.js` mounted at `/api/profiles` (strict allowlist `name`, `username`, `bio`; rejects protected fields & empty payloads; CSRF + Origin protected `PATCH /me`).
  - Implemented frontend `profileValidation.js`, `profileService.js`, `Profile.jsx`, `EditProfile.jsx`, CSS Modules, and registered `/profile/edit` before `/profile/:username` in `App.jsx` (plus link from `FeedPlaceholder.jsx`).
  - Verified **47 / 47** backend tests (`node:test`), **21 / 21** frontend tests (`vitest`), and clean `vite build` (`5.25s`).
  - Authored `docs/PROFILE_IMPLEMENTATION.md` and `docs/PROFILE_API_TESTING.md`; updated `API_REQUIREMENTS.md`, `SCREEN_INVENTORY.md`, `ACCEPTANCE_CRITERIA.md`.
## Phase 8 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 8 (pending owner review, manual browser check & live Atlas E2E):**
  - Implemented backend `postValidators.js`, `postService.js`, `postController.js`, `postRoutes.js` mounted at `/api/posts` (`POST /api/posts` text-only, strict allowlist, CSRF + Origin + `requireAuth`, `req.userId` author).
  - Implemented frontend `postValidation.js`, `postService.js`, `PostComposer.jsx` + CSS Module, integrated into `FeedPlaceholder.jsx` with temporary `"Recently created"` section using actual API response.
  - Deferred image uploads/Cloudinary to **Phase 9** and public feed (`GET /api/posts`) to **Phase 10**.
  - Verified **54 / 54** backend tests, **26 / 26** frontend tests, and clean `vite build` (`6.54s`).
  - Authored `docs/POST_CREATION_IMPLEMENTATION.md` and `docs/POST_CREATION_API_TESTING.md`; updated `API_REQUIREMENTS.md`, `ACCEPTANCE_CRITERIA.md`, `SCREEN_INVENTORY.md`.
## Phase 9 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 9 (pending owner review, real Cloudinary & live Atlas E2E):**
  - Added `multer` (`npm audit --omit=dev`: `0` vulnerabilities), `imageValidation.js` (magic-byte checks), `cloudinaryService.js` (`postearn/posts`, optimization transforms, best-effort destroy), and `uploadMiddleware.js` (memory storage, `5 MB` cap, skips JSON).
  - Updated `POST /api/posts` (`validateOrigin` → `verifyCsrfToken` → `requireAuth` → `handlePostImageUpload` → `createPost`) to support text-only, image-only, and text + image with compensating cleanup on DB save failure.
  - Extended `PostComposer` with JPEG/PNG/WebP picker, `5 MB` check, local object URL preview with `URL.revokeObjectURL` cleanup, remove button, and draft preservation on error; rendered returned image in `FeedPlaceholder`.
  - Public feed (`GET /api/posts`) deferred to **Phase 10**.
  - Verified **62 / 62** backend tests, **29 / 29** frontend tests, and clean `vite build` (`6.42s`).
  - Authored `docs/IMAGE_UPLOAD_IMPLEMENTATION.md`, `docs/CLOUDINARY_SETUP.md`, and `docs/IMAGE_UPLOAD_API_TESTING.md`.
## Phase 10 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 10 (pending owner review, live Atlas & browser QA):**
  - Updated `Post` feed index to `{ createdAt: -1, _id: -1 }` for zero-sort deterministic cursor pagination.
  - Implemented `GET /api/posts` (`requireAuth`, cursor validation, default `10` / max `20`, `limit + 1` `hasMore` check, single-batch safe `author` population).
  - Replaced `FeedPlaceholder` with modular `FeedPage`, `PostList`, and `PostCard` integrated with `PostComposer` (immediate prepend at top, dedupe, skeleton/empty/error/retry states).
  - Likes, comments, follow/unfollow, discovery, and search remain deferred to later phases.
  - Verified **69 / 69** backend tests, **35 / 35** frontend tests, and clean `vite build` (`8.16s`).
  - Authored `docs/FEED_IMPLEMENTATION.md` and `docs/FEED_API_TESTING.md`; updated `API_REQUIREMENTS.md`, `ACCEPTANCE_CRITERIA.md`, `SCREEN_INVENTORY.md`, `DATABASE_INDEXES.md`.
## Phase 11 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 11 (pending owner review, live Atlas & browser QA):**
  - Implemented `POST /api/posts/:postId/like` (`$addToSet`) and `DELETE /api/posts/:postId/like` (`$pull`) with `validateOrigin`, `verifyCsrfToken`, `requireAuth`, `validatePostIdParam`, returning `{ postId, isLiked, likeCount }` (never raw `likes[]`).
  - Integrated `likeCount` and per-user `isLiked` into `GET /api/posts` (and `likeCount: 0, isLiked: false` on `POST /api/posts` without raw `likes[]`).
  - Added stateless Heart Like button on `PostCard` controlled by single-source-of-truth state in `FeedPage` with immediate optimistic updates, per-post duplicate-request lock, server reconciliation, and rollback with inline error.
  - Comments and other social features remain deferred.
  - Verified **76 / 76** backend tests, **39 / 39** frontend tests, and clean `vite build` (`7.70s`).
  - Authored `docs/LIKE_SYSTEM_IMPLEMENTATION.md` and `docs/LIKE_API_TESTING.md`; updated `API_REQUIREMENTS.md`, `ACCEPTANCE_CRITERIA.md`, `SCREEN_INVENTORY.md`.
- **Pending to close Phase 11:**
  - Live MongoDB Atlas concurrency test & manual browser verification.
## Phase 12 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 12 (pending owner review, live Atlas & browser QA):**
  - Reused embedded `Post.comments` with **zero schema changes** and strictly two collections (`users`, `posts`).
  - Implemented `GET /api/posts/:postId/comments` (bounded `$slice` pagination, chronological, safe author fields), `POST /api/posts/:postId/comments` (strict allowlist `['text']`, trimmed 1–500 chars, atomic `$push`), and `DELETE /api/posts/:postId/comments/:commentId` (atomic `$elemMatch` + `$pull`, **comment author only** — `403 FORBIDDEN` for non-owners including post owner).
  - Updated `GET /api/posts` and `POST /api/posts` to return `commentCount` without exposing raw `comments[]`.
  - Added `CommentsSection`, `CommentIcon` / `Comments (N)` toggle on `PostCard`, `commentsByPost` single-source-of-truth state and `fetchingCommentsRef` duplicate-fetch lock in `FeedPage`, plus inline `Confirm`/`Cancel` delete confirmation and plain-text rendering.
  - Verified **83 / 83** backend tests (`node:test`), **43 / 43** frontend tests (`vitest`), and clean `vite build` (`7.98s`).
  - Authored `docs/COMMENTS_IMPLEMENTATION.md` and `docs/COMMENTS_API_TESTING.md`; updated `API_REQUIREMENTS.md`, `ACCEPTANCE_CRITERIA.md`, `SCREEN_INVENTORY.md`.
- **Pending to close Phase 12:**
  - Live MongoDB Atlas integration test & manual browser verification.
## Phase 13 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 13 (pending owner review, live Atlas & browser QA):**
  - Extended `GET /api/posts` with validated `sort` (`newest` | `oldest` | `popular`) and `type` (`all` | `text` | `image`) query params, echoing `filters: { sort, type }`.
  - Preserved zero-sort index scans on existing `{ createdAt: -1, _id: -1 }` for `newest` (forward) and `oldest` (reverse).
  - Implemented bounded MongoDB aggregation pipeline for `sort=popular` (`likeCount` computed server-side via `$size`, keyset cursor on `(likeCount, createdAt, _id)`, single-batch `Post.populate`, no raw `likes[]`/`comments[]` returned, zero schema changes).
  - Rejected mismatched sort cursors (`400 INVALID_CURSOR`), invalid `sort` (`400 INVALID_SORT`), and invalid `type` (`400 INVALID_TYPE`).
  - Added accessible `FeedToolbar` and `feedRequestIdRef` stale-response race guard in `FeedPage`, plus filter/sort-aware handling for newly created posts.
  - Verified **91 / 91** backend tests, **48 / 48** frontend tests, clean `vite build` (`7.07s`), `0` prod vulnerabilities in backend and frontend.
  - Authored `docs/FEED_FILTERING_SORTING.md` and `docs/FEED_FILTERING_API_TESTING.md`; updated `API_REQUIREMENTS.md`, `ACCEPTANCE_CRITERIA.md`, `SCREEN_INVENTORY.md`.
- **Pending to close Phase 13:**
  - Live MongoDB Atlas aggregation/index verification & interactive browser QA.
## Phase 14 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 14 (pending owner review, live Atlas & browser QA):**
  - Reused existing `User.followers` and `User.following` with **zero schema changes**, **zero new indexes**, and strictly two collections (`users`, `posts`).
  - Implemented `followValidators.js`, `followService.js` (MongoDB ACID transaction primary path + exact `returnDocument: 'before'` compensating rollback strictly for standalone `code === 20`), `followController.js`, `userRoutes.js` mounted at `/api/users`.
  - Added `isFollowing` (relative to `req.userId`) to `GET /api/profiles/:username` (keeping existing `followersCount`/`followingCount` contract).
  - Integrated server-confirmed `Follow`/`Following` button (suppressed on own profile, duplicate-click lock, `AuthContext` refresh on success) and accessible `FollowListModal` on `Profile.jsx`.
  - Verified **97 / 97** backend tests, **53 / 53** frontend tests, clean `vite build` (`7.68s`), and `0` prod audit vulnerabilities in backend and frontend.
  - Authored `docs/FOLLOW_SYSTEM_IMPLEMENTATION.md` and `docs/FOLLOW_SYSTEM_API_TESTING.md`; updated `API_REQUIREMENTS.md`, `ACCEPTANCE_CRITERIA.md`, `SCREEN_INVENTORY.md`.
- **Pending to close Phase 14:**
  - Live MongoDB Atlas ACID transaction verification & interactive browser QA.
## Phase 15 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 15 (pending owner review, live Atlas & browser QA):**
  - Implemented `searchValidators.js` (`escapeRegex`, `1–100` chars, bounded `limit <= 20`), `searchService.js` (`searchUsers` excluding `req.userId`, `searchPosts` excluding image-only posts and reusing `serializeFeedPost`), `searchController.js`, and `searchRoutes.js` mounted at `/api/search` (zero schema/index changes; strictly two collections).
  - Built `/search` (`SearchPage.jsx`, `UserResultCard.jsx`, `searchService.js`) with explicit submit, Clear button, URL-synced `?q=&tab=people|posts`, stale-response guard, `Load More` pagination, reused `followService` and `PostCard` (likes/comments), and `Search` link in `FeedPage` header.
  - Verified **103 / 103** backend tests, **57 / 57** frontend tests, clean `vite build` (`7.58s`), and `0` prod vulnerabilities in backend and frontend.
  - Authored `docs/SEARCH_DISCOVERY_IMPLEMENTATION.md` and `docs/SEARCH_DISCOVERY_API_TESTING.md`; updated `API_REQUIREMENTS.md`, `ACCEPTANCE_CRITERIA.md`, `SCREEN_INVENTORY.md`.
- **Pending to close Phase 15:**
  - Live MongoDB Atlas search/performance verification & interactive browser QA.
## Phase 16 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 16 (pending owner review, live Atlas/Cloudinary & browser QA):**
  - Added owner-only `PATCH /api/posts/:postId` (strict allowlist `['content']`, preserves image/likes/comments/author, allows clearing caption on image posts), DB-first atomic `DELETE /api/posts/:postId` (best-effort Cloudinary cleanup, never leaks `publicId`, sets `mediaCleanupPending: true` on cleanup failure), and `GET /api/posts/:postId`.
  - Updated `PostCard` with owner-only accessible `Post actions` menu (`Edit post`, `Delete post`), inline editor (`1000`-char counter, disabled when unchanged/invalid), inline delete confirmation with duplicate lock, and `Share` button (Web Share API + clipboard copy fallback).
  - Wired edit/delete handlers into `FeedPage`, `SearchPage`, and new protected `/posts/:postId` `PostDetailPage`.
  - Verified **110 / 110** backend tests, **61 / 61** frontend tests, clean `vite build` (`7.18s`), and `0` prod vulnerabilities in backend and frontend.
  - Authored `docs/POST_MANAGEMENT_IMPLEMENTATION.md` and `docs/POST_MANAGEMENT_API_TESTING.md`; updated `API_REQUIREMENTS.md`, `ACCEPTANCE_CRITERIA.md`, `SCREEN_INVENTORY.md`.
- **Pending to close Phase 16:**
  - Live MongoDB Atlas & Cloudinary deletion verification + interactive browser QA.
## Phase 17 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 17 (pending owner review & live browser visual QA):**
  - Audited all existing CSS Modules and `global.css` against `360px`, `390px`, `768px`, `1024px`, and `1440px` breakpoints (zero backend changes, zero new features, zero new deps).
  - Applied `overflow-x: clip` in `global.css`; compact `<= 420px` header with `aria-label="Postearn home"` in `FeedPage`; `font-size: 16px` mobile inputs/selects across `FeedToolbar`, `PostCard` inline editor, and `SearchPage`; `min-height: 44px` mobile hit areas across `FeedPage`, `SearchPage`, `PostCard`, `CommentsSection`, `PostList`, `FollowListModal`, `PostDetailPage`, `Profile`, and `EditProfile`; `max-width: calc(100vw - 32px)` on `PostCard` menu; and `overflow-wrap: anywhere` on long labels/errors.
  - Verified **110 / 110** backend tests, **61 / 61** frontend tests, and clean `vite build` (`6.38s`).
  - Authored `docs/RESPONSIVE_UI_AUDIT.md` and `docs/UI_ACCESSIBILITY_AUDIT.md`; updated `RESPONSIVE_DESIGN.md` and `SCREEN_INVENTORY.md`.
- **Pending to close Phase 17:**
  - Live Chrome DevTools / mobile browser visual QA (`DevToolsActivePort` unavailable).
## Phase 18 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 18 (pending owner review):**
  - Full backend, frontend, dependency, `.gitignore`, and XSS/storage audit completed with zero new features, zero schema/collection changes, and zero new deps.
  - Applied targeted hardening fixes: masked `JWT_CONFIG_*` error codes in production 5xx (`errorHandler.js`), capped `normalizeUsernameParam` length (`<= 64`, `profileValidators.js`), capped pagination `page <= 1000` (`searchValidators.js`, `followValidators.js`, `postValidators.js`), preserved `user` on non-`401` transient errors in `AuthContext.refreshUser()`, and isolated `CLOUDINARY_*` env vars inside `backend/tests/post.test.js` (`503 CLOUDINARY_NOT_CONFIGURED` test).
  - Flagged deleted `backend/.env.example` / `frontend/.env.example` templates in working tree (while confirming newly present local `backend/.env` & `frontend/.env` are properly ignored by `.gitignore:9:**/.env`).
  - Verified **110 / 110** backend tests, **61 / 61** frontend tests, clean `vite build` (`4.94s`), `0` prod vulnerabilities in backend and frontend (`2` moderate dev-only advisories remain in `nodemon` → `minimatch`).
  - Authored `docs/SECURITY_AUDIT.md` and `docs/PERFORMANCE_AUDIT.md`.
- **Pending to close Phase 18:**
  - Restore `.env.example` templates (resolved in Phase 19) & live Atlas/browser verification.
## Phase 19 Progress Log

- **Started:** 2026-12-26
- **Completed in Phase 19:**
  - Restored `backend/.env.example` and `frontend/.env.example` with placeholders matching every variable read by `env.js` and `api.js`; confirmed `.gitignore:9:**/.env` excludes both local `.env` files (zero secrets read/printed).
  - Executed **real Cloudinary** live upload & delete QA (`JPEG`, `PNG`, `WebP` uploaded to `postearn/posts` and immediately cleaned up: **6 / 6 PASS**).
  - Attempted **real MongoDB Atlas** live connection (`MONGODB_URI` present); **BLOCKED** by `MongooseServerSelectionError` → `ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR` (SSL alert 80 — IP Access List rejection across all 3 shards).
  - Verified full regression suites: **110 / 110** backend tests, **61 / 61** frontend tests, clean `vite build` (`5.50s`).
  - Authored `docs/INTEGRATION_TEST_REPORT.md` and `docs/FINAL_QA_CHECKLIST.md`.
- **Remaining blockers before Phase 20:**
  - Atlas connectivity resolved during Phase 20 verification; live browser QA checklist remains manual.
## Phase 25 Progress Log

- **Started:** 2026-12-27
- **Completed in Phase 25 (awaiting owner review, commit/push & deploy):**
  - Added `backend/src/models/Conversation.js` (`conversations`, unique `participantKey`, `{ participants: 1, lastMessageAt: -1 }`) and `backend/src/models/Message.js` (`messages`, `{ conversation: 1, createdAt: -1, _id: -1 }`, `{ conversation: 1, sender: 1, readBy: 1 }`, sparse unique `{ conversation: 1, sender: 1, clientMessageId: 1 }`). Zero changes to `User` or `Post`.
  - Added `messageValidators.js`, `createMessageLimiter()` (`30/min`), `messageService.js` (single `$group` unread aggregation — zero N+1, atomic upsert, conditional `lastMessageAt` advance, idempotent `clientMessageId`, `$addToSet` read tracking), `messageController.js`, and `messageRoutes.js` mounted at `/api/messages`.
  - Built `frontend/src/services/messageService.js`, `ConversationList`, `ConversationItem`, `ChatWindow`, `MessageBubble`, `MessageComposer`, and protected `/messages` `MessagesPage.jsx` (`5s` visibility-aware polling, stale-response sequence guard, chronological merge, mobile single-pane + `← Back`).
  - Added `Message` button on other users' profiles (`Profile.jsx`) and `Messages` links in `FeedPage.jsx` and `SearchPage.jsx`.
  - Verified **134 / 134** backend tests (`backend/tests/message.test.js`), **90 / 90** frontend tests (`frontend/src/tests/messages.test.jsx`), clean `vite build` (`7.14s`, `166` modules), **0 prod audit vulnerabilities** (backend & frontend), **0 hardcoded CSS colors**, **0 TS/Tailwind/Redux/Socket.IO packages**, `.env.example` intact, `.env` gitignored.
  - Authored `docs/DIRECT_MESSAGING_IMPLEMENTATION.md` & `docs/DIRECT_MESSAGING_API_TESTING.md`; updated `API_REQUIREMENTS.md`, `ACCEPTANCE_CRITERIA.md`, `SCREEN_INVENTORY.md`, and `PHASE_TRACKER.md`.
- **Pending to close Phase 25:**
  - Owner review, commit/push, Render/Vercel deploy, live Atlas E2E check, and interactive browser visual QA across `360px`–`1440px`.

## Phase 24 Progress Log

- **Started:** 2026-12-27
- **Completed in Phase 24 (awaiting owner review, deploy & live Atlas check):**
  - Added one-level `replySchema` (`author`, `text` 1–500 chars, timestamps) embedded as `replies` inside `commentSchema` in `backend/src/models/Post.js` (**0 new models, 0 new collections**, backward compatible with legacy comments missing `replies`).
  - Added `validateReplyIdParam`, `validateCreateReplyInput`, `validateRepliesQuery` (`default 5`, `max 20`) in `backend/src/utils/postValidators.js`.
  - Added `getCommentReplies` (DB-side aggregation with `$ifNull`, `$size`, `$sortArray`, `$slice`), `addCommentReply` (atomic `$push`), `deleteCommentReply` (atomic conditional `$pull`, reply-author-only `403`), and `replyCount`/`hasMoreReplies` on `serializeComment` in `backend/src/services/postService.js`.
  - Registered `GET/POST /api/posts/:postId/comments/:commentId/replies` and `DELETE /api/posts/:postId/comments/:commentId/replies/:replyId` in `backend/src/routes/postRoutes.js`.
  - Extended `frontend/src/services/postService.js`, `CommentsSection.jsx`, and `CommentsSection.module.css` with inline reply composer, expand/collapse threads, vertical guide indentation, `CommentAvatar` reuse, `Load more replies`, author-only delete confirmation, stale-request guards, and mobile `44px` hit areas.
  - Verified **129 / 129** backend tests (`backend/tests/reply.test.js`), **86 / 86** frontend tests (`frontend/src/tests/reply.test.jsx`), clean `vite build` (`5.32s`, `153` modules), and **0 hardcoded CSS colors** outside `tokens.css`.
  - Authored `docs/PHASE_24_COMMENT_REPLIES.md`; updated `docs/PHASE_TRACKER.md`.
- **Pending to close Phase 24:**
  - Owner review, deploy, live Atlas `$sortArray` check, and visual QA across `360px`–`1440px` before starting Phase 25.

## Phase 23 Progress Log

- **Started:** 2026-12-27
- **Completed in Phase 23 (awaiting owner review):**
  - Confirmed `User.createdAt` (`timestamps: true`) is already selected and returned safely by `serializePublicProfile` in `backend/src/services/profileService.js` (**0 backend changes, 0 schema changes**).
  - Updated `formatJoinedDate()` in `frontend/src/utils/profileValidation.js` to use `Intl.DateTimeFormat` (`en-US`, `timeZone: 'UTC'`, `formatToParts`) producing deterministic `DD MMM YYYY` (`Joined 27 Dec 2026`) and returning `''` for missing/invalid timestamps.
  - Added subtle theme-aware inline calendar icon and semantic `<time dateTime={profile.createdAt}>` on `frontend/src/pages/Profile.jsx` & `Profile.module.css`.
  - Added 7 tests in `frontend/src/tests/joinedDate.test.jsx`.
  - Verified **121 / 121** backend tests, **83 / 83** frontend tests, and clean `vite build` (`4.95s`, `153` modules).
  - Authored `docs/PHASE_23_ACCOUNT_CREATION_DATE.md`; updated `docs/PHASE_TRACKER.md`.
- **Pending to close Phase 23:**
  - Owner review and deployment / visual QA before starting Phase 24.

## Phase 22 Progress Log

- **Started:** 2026-12-27
- **Completed in Phase 22 (awaiting owner review, commit/push & Render/Vercel deploy):**
  - Reused `User.profileImage: { url, publicId }` (**0 schema changes, 0 new collections**).
  - Added `PROFILE_IMAGES_FOLDER = 'postearn/profiles'` and shared `uploadImageBuffer()` + `uploadProfileImage()` (`400×400`, `crop: 'fill'`, `gravity: 'face'`) in `backend/src/services/cloudinaryService.js`.
  - Added `handleAvatarUpload` (`multer` memory storage, `5 MB`, JPEG/PNG/WebP + magic bytes, field `avatar`) in `backend/src/middleware/uploadMiddleware.js`.
  - Added `replaceOwnAvatar` and `removeOwnAvatar` (safe upload → DB save → best-effort old-asset cleanup; compensating cleanup on DB error; never restores on remove cleanup failure) in `backend/src/services/profileService.js`.
  - Added `POST /api/profiles/me/avatar` and `DELETE /api/profiles/me/avatar` before `/:username` with `validateOrigin`, `verifyCsrfToken`, `requireAuth`.
  - Added `uploadMyAvatar` / `deleteMyAvatar` in `frontend/src/services/profileService.js`, full photo management UI in `EditProfile.jsx` / `.module.css`, and `CommentAvatar` `onError` fallback in `CommentsSection.jsx`.
  - Fixed Light theme `--color-text-muted` contrast (`#64748b` → `#556275`: `5.72:1` on main bg, `6.19:1` on card).
  - Verified **121 / 121** backend tests, **76 / 76** frontend tests, clean `vite build` (`5.41s`, `153` modules), **live Cloudinary smoke test PASS**, and **0 hardcoded CSS colors** outside `tokens.css`.
  - Authored `docs/PHASE_22_PROFILE_PICTURE.md`; updated `docs/PHASE_TRACKER.md`.
- **Pending to close Phase 22:**
  - Owner review, commit/push, Render/Vercel deploy, live Atlas avatar E2E, and visual QA across `360px`–`1440px` before authorizing Phase 23.

## Phase 21 Progress Log

- **Started:** 2026-12-27
- **Completed in Phase 21 (awaiting owner review & manual browser QA):**
  - Implemented 5 complete CSS variable themes in `frontend/src/styles/tokens.css`: `light` (`Light`), `dark` (`Dark`), `midnight` (`Midnight Blue`), `emerald` (`Emerald`), and `sunset` (`Sunset`), including dark-theme light pill backing for `logo.png` and solid WCAG-compliant danger button tokens.
  - Added `frontend/src/utils/themes.js`, `frontend/src/context/ThemeContext.jsx`, `frontend/src/hooks/useTheme.js`, `frontend/src/components/common/ThemeSelector.jsx` + `.module.css`, and synchronous FOUC-prevention bootstrap script in `frontend/index.html`.
  - Wrapped `App.jsx` with `<ThemeProvider>` and integrated `<ThemeSelector />` into `AuthLayout`, `FeedPage`, `SearchPage`, `Profile`, `EditProfile`, and `PostDetailPage`.
  - Migrated all 15 CSS Modules to semantic CSS custom properties (automated scan confirmed **0 leftover hardcoded hex/RGB/HSL colors** outside `tokens.css`).
  - Verified **110 / 110** backend tests, **69 / 69** frontend tests (including 8 new tests in `frontend/src/tests/theme.test.jsx`), and clean `vite build` (`4.93s`, `153` modules).
  - Authored `docs/PHASE_21_THEME_SYSTEM.md`; updated `docs/PHASE_TRACKER.md`.
- **Pending to close Phase 21:**
  - Owner review and live visual QA across `360px`–`1440px` viewports before authorizing Phase 22.

## Phase 20 Progress Log

- **Started:** 2026-12-27
- **Completed in Phase 20:**
  - Confirmed live DNS/SRV resolution & **live MongoDB Atlas connection** (`["posts", "users"]`, all 7 indexes verified, `explain()` checked).
  - Executed full **live Atlas + Cloudinary E2E QA**: auth/cookies (`HttpOnly`, `SameSite=Lax`), CSRF (`403`), CORS (`403`), profile edit/view, text/PNG/JPEG/WebP uploads (`415` SVG, `413 >5MB`), feed sort/filter/cursor pagination, likes idempotency, comments (author-only delete `403`), **real Atlas ACID follow transaction**, search, post edit/delete + real Cloudinary cleanup (`mediaCleanupPending=false` on all 3), logout, and complete cleanup of disposable QA data.
  - Added `frontend/vercel.json` (SPA fallback ready for `/api/:path*` Render rewrite once live URL exists).
  - Updated `README.md`, authored `docs/DEPLOYMENT_REPORT.md`, verified `.env.example` tracked and `.env` ignored.
  - Verified **110 / 110** backend tests, **61 / 61** frontend tests, clean `vite build` (`5.80s`).
  - Committed and pushed clean documentation/config changes to `https://github.com/rajdivyanshucse/Postearn` (no force-push, no secrets).
- **Pending owner action (external dashboards — no Render/Vercel CLIs installed):**
  - Deploy backend on Render, deploy frontend on Vercel, add `/api/:path*` rewrite to `frontend/vercel.json`, set `FRONTEND_URL` on Render, and run live smoke test / browser QA checklist.
