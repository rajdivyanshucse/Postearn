# Postearn — Follow / Unfollow System Implementation (Phase 14)

> **Scope:** Bidirectional follow/unfollow APIs (`POST /api/users/:userId/follow`, `DELETE /api/users/:userId/follow`), bounded `followers`/`following` listing APIs, `isFollowing` integration on `GET /api/profiles/:username`, `Follow`/`Following` button on `Profile.jsx`, and accessible `FollowListModal`.  
> **Deferred Scope:** Private accounts, follow requests, blocking, approval workflows, following-only feed, user discovery, and search remain out of scope.  
> **Database Constraint:** Strictly **two** collections (`users`, `posts`). Existing `User.followers` and `User.following` arrays are reused with **zero schema changes**, **zero new indexes**, and **no Follow model/collection**.

---

## 1. File Map

### Backend
- `backend/src/utils/followValidators.js` — `DEFAULT_FOLLOW_LIST_LIMIT` (`10`), `MAX_FOLLOW_LIST_LIMIT` (`20`), `validateUserIdParam` (`400 INVALID_ID`), `rejectFollowRequestBody` (`400 UNSUPPORTED_FOLLOW_FIELD`), `validateFollowListQuery` (`400 INVALID_PAGE` / `INVALID_LIMIT`).
- `backend/src/services/followService.js` — `setFollowRelationship` (primary MongoDB ACID transaction path + exact standalone compensating fallback) and `getFollowList` (bounded `$slice: [skip, limit + 1]` + single batched safe `User.find`).
- `backend/src/controllers/followController.js` — `followUser`, `unfollowUser`, `listFollowers`, `listFollowing`.
- `backend/src/routes/userRoutes.js` — mounts `/api/users/:userId/follow` (`POST`/`DELETE` with `validateOrigin`, `verifyCsrfToken`, `requireAuth`), `/:userId/followers` (`GET`, `requireAuth`), and `/:userId/following` (`GET`, `requireAuth`).
- `backend/src/app.js` — registers `app.use('/api/users', userRoutes)`.
- `backend/src/services/profileService.js` & `backend/src/controllers/profileController.js` — computes `isFollowing` relative to `req.userId` on `GET /api/profiles/:username` (own profile returns `isFollowing: false`; retains existing `followersCount`/`followingCount` naming contract; never exposes raw arrays).
- `backend/tests/follow.test.js` — 6 isolated HTTP tests covering transaction path, transaction abort, standalone compensating fallback + rollback, security guards, pagination, safe fields, and profile `isFollowing`.

### Frontend
- `frontend/src/services/followService.js` — `DEFAULT_FOLLOW_LIST_LIMIT`, `followUserRequest`, `unfollowUserRequest`, `getFollowersRequest`, `getFollowingRequest`.
- `frontend/src/components/profile/FollowListModal.jsx` & `FollowListModal.module.css` — accessible modal (`role="dialog"`, `aria-modal="true"`, Escape/backdrop/Close dismissal), avatar initials fallback, profile navigation closing modal, loading/empty/error/retry states, and bounded `Load More` pagination.
- `frontend/src/pages/Profile.jsx` & `Profile.module.css` — shows `Follow`/`Following` button strictly on other users' profiles (suppressed on own profile), duplicate-click lock (`followPendingRef`), server-confirmed updates only (no false success on failure), refreshes `AuthContext` after follow/unfollow, and makes `Followers`/`Following` counts clickable buttons opening `FollowListModal`.
- `frontend/src/tests/follow.test.jsx` — 5 Vitest tests covering button visibility, follow/unfollow + duplicate-click lock, failure safety, followers/following modals + retry + Load More + navigation, and empty state + Escape close.
- `frontend/src/tests/profile.test.jsx` — updated single Phase 7 assertion to reflect that other users' profiles now render the `Follow` button (and still omit `Edit Profile`).

---

## 2. Relationship Invariant & Consistency Strategy

**Invariant:** User `A` is in `B.followers` **if and only if** user `B` is in `A.following`.

### Primary Path — MongoDB Multi-Document ACID Transaction
- Targets **MongoDB Atlas** (replica set), which natively supports multi-document ACID transactions.
- `mongoose.startSession()` + `session.withTransaction(...)`:
  1. Updates `target.followers` with `$addToSet` (follow) or `$pull` (unfollow). Returns `404 USER_NOT_FOUND` (aborting transaction) if target does not exist.
  2. Updates `currentUser.following` with `$addToSet` (follow) or `$pull` (unfollow). Returns `404 USER_NOT_FOUND` (aborting transaction) if acting user does not exist.
  3. Commits both sides atomically and always calls `session.endSession()` in `finally`.

### Fallback Path — Exact Compensating Rollback (Standalone MongoDB Only)
- Activated **only** when MongoDB explicitly throws an unsupported-transaction error (`code === 20`, `codeName === 'IllegalOperation'`, or replica-set transaction message). Real write errors and conflicts are **never** swallowed into the fallback.
- Uses `returnDocument: 'before'` on step 1 (`target.followers`) to inspect whether the edge actually changed (`didTargetChange`):
  - On step 2 failure, executes the inverse update (`$pull` or `$addToSet`) with `.lean()` **only if `didTargetChange === true`** — guaranteeing a failed duplicate follow never deletes a pre-existing edge.
- **Limitation:** Compensating rollback narrows the partial-write window on standalone MongoDB instances, but is **not** strictly ACID if the Node process crashes before compensation completes. Production deployments on MongoDB Atlas use the full ACID transaction path.

---

## 3. API Summary

- **`POST /api/users/:userId/follow`** (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
  - Rejects non-empty request bodies (`400 UNSUPPORTED_FOLLOW_FIELD`), invalid ObjectId (`400 INVALID_ID`), self-follow (`400 SELF_FOLLOW_NOT_ALLOWED`), missing user (`404 USER_NOT_FOUND`).
  - Returns `200 OK`: `{ success: true, message: "User followed successfully.", data: { targetUserId, isFollowing: true, followersCount, followingCount } }`.
- **`DELETE /api/users/:userId/follow`** (`validateOrigin`, `verifyCsrfToken`, `requireAuth`)
  - Same guards; idempotent repeated unfollow.
  - Returns `200 OK`: `{ success: true, message: "User unfollowed successfully.", data: { targetUserId, isFollowing: false, followersCount, followingCount } }`.
- **`GET /api/users/:userId/followers?page=1&limit=10`** & **`GET /api/users/:userId/following?page=1&limit=10`** (`requireAuth`)
  - Bounded `$slice: [skip, limit + 1]` (`limit` default `10`, max `20`) + single batched `User.find({ _id: { $in: pageIds } }).select('name username profileImage.url')`.
  - Returns `200 OK`: `{ success: true, data: { users: [{ _id, name, username, profileImage: { url } }], pagination: { page, limit, hasMore } } }`.
- **`GET /api/profiles/:username`** (`requireAuth`)
  - Keeps existing `followersCount` and `followingCount` contract and adds `isFollowing` (`true`/`false`) for the authenticated viewer (own profile returns `isFollowing: false`).

---

## 4. Security Rules & Feed Separation

- Follower identity is derived exclusively from `req.userId`.
- All requests manipulating body fields (`followerId`, `followers`, `following`, etc.) are rejected server-side with `400 UNSUPPORTED_FOLLOW_FIELD`.
- Passwords, emails, `profileImage.publicId`, and raw `followers[]`/`following[]` arrays are never returned.
- The public authenticated feed (`GET /api/posts`) remains completely unchanged — all filtering (`all`/`text`/`image`), sorting (`newest`/`oldest`/`popular`), cursor pagination, likes, comments, and post creation continue to behave identically.
