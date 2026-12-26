# Postearn — Project Requirements Document

> **Document Status:** Draft (Phase 1 — Discovery & Requirement Analysis)  
> **Reference Status:** ⚠️ The 18-screenshot TaskPlanet Social Page PDF reference document was **not found** in the repository or parent workspace (`C:\projects\Postearn\Postearn`). Visual and UX references below are provisional and must be reconciled once the PDF is supplied by the project owner.

---

## 1. Project Overview

**Postearn** is a full-stack social posting web application inspired by the Social Page of TaskPlanet, built as a competitive Full Stack Internship assignment. Users can create accounts, publish text and image posts to a shared social feed, engage with posts through likes and comments, follow other users, maintain personal profiles, discover accounts, and search across users and posts.

---

## 2. Problem Statement

Modern social feeds require cohesive end-to-end engineering across authentication, media storage, relational data modeling within NoSQL constraints, responsive UI, and secure authorization—without sacrificing simplicity or performance. The goal of Postearn is to deliver a clean, responsive, production-deployed social posting platform demonstrating strong full-stack fundamentals under strict scope and architectural constraints: **JavaScript only (no TypeScript)**, **no Tailwind CSS**, and **exactly two MongoDB collections (`Users` and `Posts`)**.

---

## 3. Project Objectives

1. Deliver a secure, authenticated social posting experience with instant visual feedback for likes and comments.
2. Implement clean RESTful APIs using Node.js, Express.js, Mongoose, and MongoDB Atlas using strictly **two collections**.
3. Store all uploaded images reliably in **Cloudinary**, persisting only URLs and asset identifiers (`publicId`) in MongoDB.
4. Ensure robust security practices: `bcrypt` password hashing, JWT authentication, strict ownership checks for edits/deletions, input validation, and safe error handling.
5. Provide a **desktop-first responsive interface** that remains polished and usable across tablet and mobile viewports.
6. Deploy a production-ready build on **Vercel** (frontend), **Render** (backend), and **MongoDB Atlas** (database).

---

## 4. Target Users

| Persona | Description | Primary Goals |
| :--- | :--- | :--- |
| **New Visitor (Guest)** | Unauthenticated visitor arriving at Postearn | Register a new account or log in to access the social feed. |
| **Active Creator (Authenticated User)** | Logged-in user posting updates and images | Share text/image posts, manage own posts, update profile, grow followers. |
| **Engaged Reader (Authenticated User)** | Logged-in user browsing and interacting | Discover people, read the shared feed, like/unlike posts, comment, follow users, search content. |
| **Assignment Reviewer / Evaluator** | Technical reviewer assessing code quality, UX, and edge cases | Quickly sign up/log in, test CRUD/social flows, verify responsiveness, security, and deployment stability. |

---

## 5. Fixed Technology Stack & Strict Restrictions

### Approved Stack

| Layer | Technology |
| :--- | :--- |
| Frontend Framework | React.js + Vite |
| Language | JavaScript (ES6+) and JSX |
| Backend Runtime & Framework | Node.js + Express.js |
| Database | MongoDB Atlas |
| ODM | Mongoose |
| Authentication | JWT (`jsonwebtoken`) + `bcrypt` |
| Image Storage | Cloudinary |
| Styling | Plain CSS (or CSS Modules) **or** Material UI (final choice to be confirmed before Phase 2/UI setup) |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |
| Database Hosting | MongoDB Atlas |

### Strict Restrictions

- ❌ **No TypeScript** (`.ts` / `.tsx` strictly prohibited).
- ❌ **No Tailwind CSS**.
- ❌ **No third MongoDB collection** — only `users` and `posts` are permitted.
- ❌ Do not alter the approved technology stack without explicit project owner approval.

---

## 6. Functional Requirements

| ID | Category | Requirement Description | Priority |
| :--- | :--- | :--- | :--- |
| FR-01 | Authentication | Users can register with name, username, email, and password. Email and username must be unique (case-insensitive). | Mandatory |
| FR-02 | Authentication | Passwords must be hashed with `bcrypt` before saving and must never be returned in API responses. | Mandatory |
| FR-03 | Authentication | Users can log in with email and password and receive a signed JWT token representing their session. | Mandatory |
| FR-04 | Authentication | Authenticated sessions persist across page reloads and expire gracefully when the JWT is invalid or expired. | Mandatory |
| FR-05 | Authentication | Users can log out, clearing client-side session credentials and redirecting to Login. | Mandatory |
| FR-06 | Feed | Authenticated users can view a public (shared) chronological feed of posts from all users, newest first, with pagination. | Mandatory |
| FR-07 | Feed | Feed supports optional filtering between **All Posts** and **Following** (TBD confirmation against TaskPlanet screenshots). | Approved / Optional |
| FR-08 | Posts | Authenticated users can create a post containing text content, an image, or both (an empty post with neither text nor image is rejected). | Mandatory |
| FR-09 | Media Upload | Post images and profile images are uploaded to Cloudinary; MongoDB stores only `{ url, publicId }`. | Mandatory |
| FR-10 | Posts | Post authors can edit their own post's text and/or replace or remove its image. | Approved |
| FR-11 | Posts | Post authors can delete their own posts (with confirmation), triggering best-effort cleanup of the associated Cloudinary image. | Approved |
| FR-12 | Likes | Authenticated users can like and unlike any post. Duplicate likes by the same user are prevented. | Mandatory |
| FR-13 | Likes | Like state and like count update **immediately** in the UI (optimistic update or immediate reconciliation, rolling back on API failure). | Mandatory |
| FR-14 | Comments | Authenticated users can view comments on any post and submit new comments. Comments are embedded in the `Post` document. | Mandatory |
| FR-15 | Comments | New comments appear **immediately** in the UI and duplicate rapid submissions are prevented. | Mandatory |
| FR-16 | Comments | Comment authors (and optionally post authors — see Open Questions) can delete comments. | Approved |
| FR-17 | Profiles | Authenticated users can view any user's profile, including avatar, name, username, bio, post count, follower count, following count, and that user's posts. | Approved |
| FR-18 | Profiles | Users can edit their own profile (`name`, `username`, `bio`, `profileImage`). | Approved |
| FR-19 | Social Graph | Authenticated users can follow and unfollow other users (self-follow is disallowed). Counts update immediately. | Approved |
| FR-20 | Social Graph | Users can view the **Followers** list and **Following** list for any user profile. | Approved |
| FR-21 | Discovery | Authenticated users can browse a User Discovery view listing users to follow (with follow/unfollow actions). | Approved |
| FR-22 | Search | Authenticated users can search for users (by name or username) and posts (by content keyword), viewing categorized results. | Approved |
| FR-23 | Routing | Invalid routes display a clear 404 Not Found page with navigation back to the Social Feed or Login. | Approved |

---

## 7. Non-Functional Requirements

| ID | Category | Requirement |
| :--- | :--- | :--- |
| NFR-01 | Responsiveness | Desktop-first responsive layout targeting Desktop (`>= 1024px`), Tablet (`768px–1023px`), and Mobile (`< 768px`) with no horizontal overflow or unusable controls. |
| NFR-02 | Security | `bcrypt` password hashing (cost factor `>= 10`), JWT signature verification with strong env-stored secret, ownership checks on mutations, strict CORS allowlist (Vercel origin + localhost), HTTP security headers (`helmet`), input validation/sanitization, safe error responses (no stack traces in production). |
| NFR-03 | Media & Payload Safety | Server-side MIME type check (JPEG, PNG, WebP, GIF optional — see ambiguities) and file size limit (e.g., max 5 MB) before forwarding to Cloudinary. |
| NFR-04 | Performance | Indexed MongoDB queries, paginated feeds/lists (default `10–20` items per page), lazy-loaded images, debounced search input (`300–400ms`), and immediate UI updates for likes/comments. |
| NFR-05 | Reliability & Resilience | Graceful handling of MongoDB connection failures (clear 503 response + health endpoint), Cloudinary upload failures, expired tokens, and Render free-tier cold starts (frontend loading/retry state). |
| NFR-06 | Maintainability | Clean separation of concerns (routes → controllers → services/utils → models on backend; pages → components → hooks/context → api client on frontend), ES6+ JavaScript, ESLint configuration, `.env.example` templates. |
| NFR-07 | Accessibility | Semantic HTML landmarks, form labels, visible focus indicators, keyboard-navigable dialogs/buttons, `alt` text on images, sufficient color contrast. |
| NFR-08 | Browser Compatibility | Latest stable versions of Chrome, Edge, Firefox, and Safari. |
| NFR-09 | Data Integrity | Strictly 2 MongoDB collections (`users` and `posts`). No plain-text passwords, no orphan references created by failed operations, idempotent like/follow endpoints. |

---

## 8. User Permissions Matrix

| Action | Guest (Unauthenticated) | Authenticated User (Non-Owner) | Authenticated User (Owner) |
| :--- | :---: | :---: | :---: |
| Register / Log in | ✅ | Redirect to Feed | Redirect to Feed |
| View Social Feed | ❌ (TBD — confirm below) | ✅ | ✅ |
| Create Post | ❌ | ✅ | ✅ |
| View Post Details & Comments | ❌ | ✅ | ✅ |
| Like / Unlike Any Post | ❌ | ✅ | ✅ |
| Add Comment on Any Post | ❌ | ✅ | ✅ |
| Edit Post | ❌ | ❌ (`403 Forbidden`) | ✅ |
| Delete Post | ❌ | ❌ (`403 Forbidden`) | ✅ |
| Delete Comment | ❌ | ❌ (`403 Forbidden`) | ✅ (Comment author; post-owner moderation TBD) |
| View User Profile / Followers / Following | ❌ | ✅ | ✅ |
| Edit Profile | ❌ | ❌ (`403 Forbidden`) | ✅ |
| Follow / Unfollow Another User | ❌ | ✅ | ❌ (Self-follow blocked) |
| Browse User Discovery & Search | ❌ | ✅ | ✅ |

---

## 9. Core User Journeys

1. **Onboarding & Access:** Guest signs up → receives JWT → lands on Social Feed → session persists on reload → logs out when finished.
2. **Publishing Content:** Authenticated user opens Create Post → writes text and optionally attaches an image → image uploads to Cloudinary → post saves to `posts` → appears at the top of the feed.
3. **Feed Engagement:** User scrolls Social Feed → likes/unlikes posts with instant feedback → opens Post Comments → submits a comment and sees it appear immediately.
4. **Content Management:** Post author notices a typo → edits post text and/or replaces image → saves changes → later deletes an outdated post via confirmation dialog.
5. **Network Building & Discovery:** User searches for a classmate or opens User Discovery → views their profile → follows them → verifies updated Followers/Following lists and counts.
6. **Identity Management:** User navigates to Edit Profile → updates bio and uploads a new profile avatar → saves changes → sees updated details across profile and posts.

---

## 10. Mandatory Assignment Requirements

> **Note:** The official assignment brief PDF/prompt text was not present in the workspace. Based on the Phase 1 project brief, the following items are classified as mandatory:

- Full-stack application using the fixed stack (React + Vite JS/JSX, Express + Node, MongoDB Atlas + Mongoose, JWT + bcrypt, Cloudinary, CSS or Material UI).
- User authentication (Register, Login, Logout, protected routes, bcrypt hashing, JWT verification).
- Public social feed visible to authenticated users.
- Creating posts (text and/or image upload via Cloudinary).
- Liking and unliking posts with duplicate-like prevention and immediate UI updates.
- Commenting on posts (embedded in `Post` documents) with immediate UI updates and duplicate-submission prevention.
- Ownership enforcement (users can edit/delete only their own posts).
- Exactly two MongoDB collections (`users` and `posts`).
- Desktop-first responsive design working on desktop, tablet, and mobile.
- Production deployment on Vercel (frontend), Render (backend), and MongoDB Atlas (database).

---

## 11. Additional Approved Features

Beyond core feed posting and engagement, the following screens and capabilities are approved in the Phase 1 scope:

- Edit post (text and image replacement/removal)
- Delete post (with confirmation and Cloudinary cleanup)
- Delete own comment
- User profile view with authored posts and stats
- Edit profile (name, username, bio, profile image)
- Follow / unfollow system (stored as ObjectId arrays inside `users`)
- Followers list and Following list
- User discovery page
- Search functionality across users and posts
- 404 Not Found page

---

## 12. Out-of-Scope Functionality

The following features are explicitly **excluded** from Postearn (even if TaskPlanet's broader product includes them):

- Task marketplaces, gig listings, rewards, coins, points, wallets, payouts, or referral earnings systems.
- Direct messaging / real-time chat / WebSockets.
- Persistent notification center or separate `notifications` collection.
- Separate `comments`, `likes`, `follows`, `sessions`, or `refreshTokens` collections (violates the 2-collection rule).
- Video uploads, audio posts, stories, reels, polls, or multi-image carousels (single image per post unless approved later).
- Hashtag/trending analytics engine, bookmark collections, or repost/share tracking tables.
- OAuth / social login (Google, GitHub) and two-factor authentication.
- Admin moderation dashboard, content reporting queue, or role-based access control beyond post/profile ownership.
- Email verification / password reset emails (requires third-party email service not in approved stack).
- Nested/threaded comment replies (flat embedded comment list only to keep schema simple and bounded).

---

## 13. Engineering Decisions & Open Questions

### Confirmed Engineering Decisions
1. Desktop-first responsive design; supports mobile and tablet.
2. Feed is public to authenticated users.
3. Passwords are never stored in plain text (`bcrypt`).
4. Images are uploaded to Cloudinary; MongoDB stores URLs and `publicId`.
5. Comments are embedded in `Post` documents.
6. Likes reference `User` ObjectIds inside `Post` documents.
7. Exactly **two** MongoDB collections (`users` and `posts`).
8. Users may edit or delete only their own posts.
9. Like and comment updates reflect immediately in the frontend.

### Open Questions Requiring Project Owner Confirmation
1. **TaskPlanet Reference PDF:** Please share or place the 18-screenshot PDF in the workspace (e.g., `reference/`) so visual layout, navigation chrome, tab structure, and color palette can be aligned accurately.
2. **Styling Library:** Confirm **Plain CSS / CSS Modules** vs **Material UI (MUI)** (Tailwind is prohibited).
3. **Unauthenticated Feed Access:** Engineering Decision #3 states *"The feed is public to authenticated users."* Confirm that unauthenticated visitors hitting `/` should be redirected to `/login` (no anonymous feed preview).
4. **Post Content Rule:** Can a post be **image-only** (no text) or **text-only** (no image), or is text always required? Recommended default: require *at least one* of `content` or `image`.
5. **Comment Moderation & Editing:** Should **post authors** be allowed to delete others' comments on their own posts, or only the **comment author**? Should comment editing be supported?
6. **JWT Storage Strategy:** `Authorization: Bearer <token>` (stored in `localStorage` or memory) vs `HttpOnly; Secure; SameSite=None` cookie across Vercel and Render domains.
7. **Official Assignment Brief Check:** Confirm there are no extra mandatory criteria from the internship prompt (e.g., specific README requirements, seeded demo credentials, or Swagger/Postman docs).
8. **Allowed Image Formats & Size:** Confirm JPEG/PNG/WebP (and whether GIF is permitted) with a 5 MB max limit.
