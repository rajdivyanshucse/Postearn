# Postearn — User Profile Management Implementation

> **Implemented in Phase 7:** Backend profile REST APIs + frontend `/profile/:username` and `/profile/edit` pages using JavaScript/JSX, CSS Modules, and the existing `User` Mongoose model (`users` collection).  
> **Database Constraint:** Strictly **two** collections remain (`users`, `posts`). No schema changes and no new models were introduced.

---

## 1. File Map

### Backend
- `backend/src/utils/profileValidators.js` — `normalizeUsernameParam`, `ALLOWED_PROFILE_FIELDS` (`name`, `username`, `bio`), `validateProfileUpdateInput` (strict allowlist rejecting protected/unsupported keys & empty payloads)
- `backend/src/services/profileService.js` — `serializePublicProfile`, `getProfileByUsername`, `getOwnProfile`, `updateOwnProfile` (explicit field assignment + `user.save()` + duplicate username `409`)
- `backend/src/controllers/profileController.js` — HTTP handlers for `getMyProfile`, `updateMyProfile`, `getPublicProfile`
- `backend/src/routes/profileRoutes.js` — mounts `/me` before `/:username` with `requireAuth`, plus `validateOrigin` + `verifyCsrfToken` on `PATCH /me`
- `backend/src/app.js` — mounts `/api/profiles`

### Frontend
- `frontend/src/utils/profileValidation.js` — `validateProfileForm`, `getInitials`, `formatJoinedDate`
- `frontend/src/services/profileService.js` — `getProfileByUsername`, `getMyProfile`, `updateMyProfile`
- `frontend/src/pages/Profile.jsx` & `Profile.module.css` — `/profile/:username`
- `frontend/src/pages/EditProfile.jsx` & `EditProfile.module.css` — `/profile/edit`
- `frontend/src/App.jsx` — registers `/profile/edit` before `/profile/:username` (both wrapped in `ProtectedRoute`)
- `frontend/src/pages/FeedPlaceholder.jsx` — adds `"View My Profile"` link

---

## 2. Backend Endpoints

| Method | Path | Middleware | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/profiles/me` | `requireAuth` | Fetch authenticated user's own safe profile |
| `PATCH` | `/api/profiles/me` | `validateOrigin`, `verifyCsrfToken`, `requireAuth` | Update allowlisted fields (`name`, `username`, `bio`) only |
| `GET` | `/api/profiles/:username` | `requireAuth` | Fetch any user's public profile by normalized username |

### Serialized Safe Profile Shape
```json
{
  "_id": "660f112233445566778899aa",
  "name": "Aarav Sharma",
  "username": "aarav_sharma",
  "bio": "Building Postearn",
  "profileImage": { "url": "" },
  "followersCount": 1,
  "followingCount": 1,
  "createdAt": "2026-12-01T10:00:00.000Z"
}
```
Never returned: `password`, `email`, `followers[]`, `following[]`, `profileImage.publicId`, `__v`.

---

## 3. Validation & Mass-Assignment Protection

- **`name`:** Trimmed string, `2–60` characters.
- **`username`:** Trimmed, lowercased string, `3–30` characters, `/^[a-z0-9_]+$/`, reserved route words rejected, duplicate returns `409 DUPLICATE_USERNAME`.
- **`bio`:** Trimmed string, max `200` characters (`""` allowed to clear bio).
- **Allowlist:** Only `name`, `username`, and `bio` are permitted. Sending empty payload returns `400 EMPTY_PROFILE_UPDATE`. Sending any other key (`email`, `password`, `followers`, `following`, `profileImage`, `_id`, etc.) returns `400 UNSUPPORTED_PROFILE_FIELD`.
- **Ownership:** Always derived from authenticated `req.userId` (HttpOnly JWT cookie) — never from request body.

---

## 4. Frontend Behavior & Strict Phase Boundaries

- **`/profile/:username`:** Shows avatar (or deterministic initials fallback — no upload/delete/Cloudinary calls yet), name, `@username`, bio, followers/following counts, joined date, `Edit Profile` link **only** on own profile, and a clean Posts placeholder card. No follow/unfollow controls yet.
- **`/profile/edit`:** Pre-fills current profile values, shows read-only email (password not editable), client-side validation + bio character counter (`0/200`), saving state + duplicate-submit lock, duplicate username (`409`) field error, Cancel navigation, `refreshUser()` to sync `AuthContext`, and redirect back to `/profile/:updatedUsername` with success banner.
- **Responsive Design:** Desktop horizontal header (`96px` avatar), tablet (`84px` avatar), mobile stacked layout (`76px` avatar, full-width buttons, `16px` inputs).
