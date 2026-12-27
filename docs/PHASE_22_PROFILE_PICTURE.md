# Postearn V2 — Phase 22: Profile Picture Upload & Management

> **Scope:** Complete authenticated profile picture upload, replacement, preview, and removal reusing the existing `User.profileImage: { url, publicId }` field, existing `multer` / magic-byte validation, existing Cloudinary service, and the five-theme design system. Also resolves the Phase 21 Light theme muted-text contrast warning.

---

## 1. Database Changes

- **Zero schema changes, zero new models, zero new collections.**
- Reuses the existing `profileImage: { url, publicId }` subdocument on `User` (`users` collection).
- Strictly two MongoDB collections remain: `users` and `posts`.

---

## 2. API Endpoints

Both routes are registered under `/api/profiles` **before** `/:username` in `backend/src/routes/profileRoutes.js`.

| Method | Path | Middleware | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/profiles/me/avatar` | `validateOrigin` → `verifyCsrfToken` → `requireAuth` → `handleAvatarUpload` → `uploadMyAvatar` | Upload or replace the authenticated user's profile picture (`multipart/form-data`, field name `avatar`). |
| `DELETE` | `/api/profiles/me/avatar` | `validateOrigin` → `verifyCsrfToken` → `requireAuth` → `removeMyAvatar` | Remove the authenticated user's profile picture and clean up the stored Cloudinary asset. |

### Response Shape (`200 OK`)

```json
{
  "success": true,
  "message": "Profile picture updated successfully.",
  "data": {
    "user": {
      "_id": "...",
      "name": "Aarav Sharma",
      "username": "aarav_sharma",
      "bio": "...",
      "profileImage": { "url": "https://res.cloudinary.com/.../postearn/profiles/..." },
      "followersCount": 2,
      "followingCount": 1,
      "isFollowing": false,
      "createdAt": "..."
    }
  }
}
```

- When best-effort Cloudinary cleanup fails *after* MongoDB succeeds, the response includes `"mediaCleanupPending": true` without exposing `publicId` or internal credentials.
- `PATCH /api/profiles/me` remains unchanged and continues rejecting `profileImage` injection (`400 UNSUPPORTED_PROFILE_FIELD`).

---

## 3. Upload Validation & Security Controls

Reuses `multer.memoryStorage()` (`backend/src/middleware/uploadMiddleware.js`) and `validateUploadedImageFile()` (`backend/src/utils/imageValidation.js`):

- **Allowed formats:** `JPEG`, `PNG`, `WebP` (both declared MIME type and actual file **magic bytes** verified; mismatches rejected).
- **Size limit:** `5 MB` max (`413 IMAGE_TOO_LARGE`).
- **Single-file enforcement:** Only field `avatar` accepted; extra/multiple files rejected (`400 INVALID_UPLOAD`).
- **Missing file / non-multipart:** Rejected with `400 AVATAR_REQUIRED`.
- **Unsupported / forged content:** Rejected with `415 UNSUPPORTED_IMAGE_TYPE` or `415 INVALID_IMAGE_SIGNATURE`.
- **No permanent local storage:** Buffers stay strictly in memory and stream directly to Cloudinary.
- **Ownership:** Derived exclusively from authenticated `req.userId`. Request-body `userId`, `url`, and `publicId` values are completely ignored.
- **Secrets & sanitization:** Cloudinary credentials stay backend-only. API responses never expose `publicId`, `password`, `email`, or raw `followers`/`following` arrays.
- **CSRF & Origin:** Both `POST` and `DELETE` enforce `validateOrigin` and double-submit `verifyCsrfToken`.

---

## 4. Cloudinary Integration

Added `PROFILE_IMAGES_FOLDER = 'postearn/profiles'` and shared `uploadImageBuffer()` helper in `backend/src/services/cloudinaryService.js`:

- **Folder:** `postearn/profiles` (separate from `postearn/posts`).
- **Resource type:** `image`, `allowed_formats: ['jpg', 'jpeg', 'png', 'webp']`.
- **Transformations:**
  - `{ width: 400, height: 400, crop: 'fill', gravity: 'face' }` — crisp 1:1 square avatar suitable for `96px` retina profile headers and smaller thumbnails across feeds, comments, search, and modals.
  - `{ quality: 'auto:good', fetch_format: 'auto' }` — automatic compression and format negotiation.

### Safe Replacement Sequence

1. Upload new buffer to Cloudinary (`postearn/profiles`). If upload fails, MongoDB stays untouched (`502 CLOUDINARY_UPLOAD_FAILED`).
2. Atomically update `User.profileImage` in MongoDB (`returnDocument: 'after'`, `runValidators: true`).
3. If MongoDB update fails after upload, run compensating `deleteCloudinaryAsset(uploaded.publicId)` and rethrow the error (previous avatar remains intact).
4. Only after MongoDB confirms replacement, attempt best-effort `deleteCloudinaryAsset(previousPublicId)`. If old cleanup fails, preserve the new avatar in MongoDB, log a sanitized warning, and return `mediaCleanupPending: true`.

### Safe Removal Sequence

1. Atomically clear `User.profileImage` (`{ url: '', publicId: '' }`) in MongoDB first.
2. Attempt best-effort `deleteCloudinaryAsset(previousPublicId)`.
3. If cleanup fails, do **not** restore the deleted profile image in MongoDB; log a sanitized warning and return `mediaCleanupPending: true`.

---

## 5. Frontend Implementation

- **API client (`frontend/src/services/profileService.js`):** Added `uploadMyAvatar(file)` (`POST /profiles/me/avatar` with `FormData`) and `deleteMyAvatar()` (`DELETE /profiles/me/avatar`).
- **Edit Profile UI (`frontend/src/pages/EditProfile.jsx` & `.module.css`):**
  - Independent Profile Picture section above the text form so photo uploads/removals never clobber unsaved Name/Username/Bio edits.
  - Displays current avatar (`onError` fallback to initials) or live `URL.createObjectURL()` preview with filename and size metadata.
  - Accessible native `<input type="file" accept="image/jpeg,image/png,image/webp">` triggered by `Upload Photo` / `Change Photo` button.
  - Reuses `validateImageFile()` from `frontend/src/utils/postValidation.js`.
  - `Save Photo` (`Uploading...` state + `avatarPendingRef` duplicate-submission lock), `Cancel Preview` (revokes object URL and clears input), and `Remove Photo` with inline `Confirm Remove` / `Keep Photo` confirmation.
  - Revokes object URLs on cancel, replacement, upload success, and component unmount.
  - Calls `refreshUser()` after upload/removal so `AuthContext` updates immediately.
- **Avatar consistency across app:**
  - Verified avatar + `onError` initials fallback across `Profile`, `EditProfile`, `PostCard`, `CommentsSection` (added `CommentAvatar` with `onError` fallback and `key={url}` reset), `UserResultCard`, and `FollowListModal`.
- **Theme & Responsive support:**
  - All controls use semantic CSS custom properties (automated scan confirmed **0 leftover hardcoded colors** outside `tokens.css`).
  - Mobile (`<= 767px`) stacks cleanly with `min-height: 44px` touch targets across all avatar action buttons.

---

## 6. Light Theme Muted-Text Contrast Fix

Updated Light theme `--color-text-muted` in `frontend/src/styles/tokens.css` from `#64748b` to `#556275`.

| Surface | Previous (`#64748b`) | Updated (`#556275`) | WCAG AA (`4.5:1`) |
| :--- | :---: | :---: | :---: |
| Page background (`#f4f6f9`) | `4.40:1` | **`5.72:1`** | Pass |
| Surface (`#f8fafc`) | — | **`5.92:1`** | Pass |
| Secondary surface (`#f1f5f9`) | — | **`5.65:1`** | Pass |
| Card (`#ffffff`) | `4.76:1` | **`6.19:1`** | Pass |

---

## 7. Test & Verification Results

### Automated Mocked / Isolated HTTP Tests

- **Backend (`npm test`):** **121 / 121 passed** (15 suites, `0` failed, `11.48s`) — includes 11 new tests in `backend/tests/avatar.test.js` covering JPEG/PNG/WebP uploads, safe replacement ordering, removal ordering, missing/non-multipart/SVG/invalid magic-byte/>5 MB rejections, auth/CSRF/Origin enforcement, Cloudinary failure, DB failure compensating cleanup, old-image cleanup failure, removal cleanup failure, and cross-user body-injection resistance.
- **Frontend (`npm test -- --run`):** **76 / 76 passed** (12 files, `0` failed, `0` unhandled errors, `31.19s`) — includes 7 new tests in `frontend/src/tests/avatar.test.jsx` covering default/existing avatar display, client-side validation (SVG + >5 MB), preview + cancel/revoke, FormData upload + duplicate-submit lock + AuthContext refresh, upload failure preview preservation, confirmed removal, and all 5 themes on Edit Profile.
- **Production build (`npm run build`):** **Succeeded** in `5.41s` (`153` modules, `dist/index.html 0.92 kB`, `dist/assets/index-n-1Zuf7V.css 74.04 kB`, `dist/assets/index-CiTQEnaE.js 434.64 kB`).

### Live Integration Verification (Separate from Mocked Tests)

- **Live Cloudinary avatar smoke test:** **PASS** — uploaded a disposable 1×1 PNG via `uploadProfileImage()` to `postearn/profiles/`, verified HTTPS `res.cloudinary.com` delivery (`folderOk: true`, `httpsOk: true`), and immediately deleted it via `deleteCloudinaryAsset()` (`deletedOk: true`). Zero credentials printed.
- **Live MongoDB Atlas avatar E2E:** Not re-run specifically for `POST/DELETE /api/profiles/me/avatar` in this session (controller/service flows were verified via isolated HTTP tests). Full live Atlas end-to-end avatar upload/replace/delete after deploying to Render remains recommended.

---

## 8. Remaining Limitations

- **Deployment required:** Both Vercel (Phases 21–22 frontend) and Render (Phase 22 backend routes + previously pending `7645e96` profile posts route) need to be deployed from `main` once these changes are committed and pushed.
- **No client-side cropper:** By design (zero unnecessary dependencies), Cloudinary applies automatic `400×400` `fill` with `gravity: 'face'` cropping.
- **Manual visual QA:** Browser inspection across `360px`–`1440px` in all 5 themes is recommended after deployment.
