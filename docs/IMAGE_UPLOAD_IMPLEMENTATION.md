# Postearn — Image Upload & Cloudinary Implementation (Phase 9)

> **Scope:** Supports **text-only**, **image-only**, and **text + image** post creation via `POST /api/posts` with server-side **Cloudinary** uploads.  
> **Deferred Scope:** Public social feed (`GET /api/posts`) and feed pagination belong to **Phase 10**.  
> **Database Constraint:** Strictly **two** collections (`users`, `posts`). Existing `Post.js` schema reused unchanged (`image: { url, publicId }`).

---

## 1. File Map

### Backend
- `backend/src/config/cloudinary.js` — dynamic credential reader (`isCloudinaryConfigured`, `configureCloudinaryIfReady`)
- `backend/src/utils/imageValidation.js` — `MAX_IMAGE_SIZE_BYTES` (`5 MB`), `ALLOWED_IMAGE_MIME_TYPES`, `detectImageMimeFromBuffer` (magic-byte check for JPEG, PNG, WebP), `validateUploadedImageFile`
- `backend/src/services/cloudinaryService.js` — `uploadPostImage` (streams buffer to `postearn/posts` with optimization), `deleteCloudinaryAsset` (best-effort cleanup), safe `503 CLOUDINARY_NOT_CONFIGURED` fail-safe
- `backend/src/middleware/uploadMiddleware.js` — `multer.memoryStorage()` single-file upload (`image` field, `5 MB` cap, skips JSON requests cleanly)
- `backend/src/utils/postValidators.js` — updated to accept optional `content` when `hasImage === true`; strictly rejects empty posts and injected fields (`image`, `imageUrl`, `publicId`, `author`, `userId`, `likes`, `comments`)
- `backend/src/services/postService.js` — `createPostRecord` with upload-before-save and compensating Cloudinary cleanup on DB failure
- `backend/src/controllers/postController.js` — `createPostHandler` factory supporting dependency injection for unit tests
- `backend/src/routes/postRoutes.js` — middleware order: `validateOrigin` → `verifyCsrfToken` → `requireAuth` → `handlePostImageUpload` → `createPost`

### Frontend
- `frontend/src/utils/postValidation.js` — `validateImageFile`, updated `validatePostContent(raw, { hasImage })`
- `frontend/src/services/postService.js` — sends JSON for text-only posts, `FormData` (automatic multipart boundary) when an image is attached
- `frontend/src/components/posts/PostComposer.jsx` & `PostComposer.module.css` — file picker, local object URL preview with `URL.revokeObjectURL` cleanup, Remove button, validation, upload loading state, draft preservation on error
- `frontend/src/pages/FeedPlaceholder.jsx` & `FeedPlaceholder.module.css` — renders `post.image.url` alongside optional text in `"Recently created"`

---

## 2. Upload Security & Failure Handling

1. **Pre-upload guards:** `validateOrigin`, `verifyCsrfToken`, and `requireAuth` run **before** `multer` buffers any uploaded file into RAM.
2. **Memory-only buffering:** `multer.memoryStorage()` avoids writing user uploads to server disk.
3. **File validation:**
   - Max size: `5 MB` (`413 IMAGE_TOO_LARGE`).
   - Allowed MIME types: `image/jpeg`, `image/png`, `image/webp` (`415 UNSUPPORTED_IMAGE_TYPE`).
   - **Magic-byte signature check:** Verifies actual JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), or WebP (`RIFF....WEBP`) headers match declared MIME type (`415 INVALID_IMAGE_SIGNATURE`).
   - Only a single file in field `"image"` is accepted (`400 INVALID_UPLOAD`).
4. **No injection:** Client-supplied `image`, `imageUrl`, `publicId`, `author`, `userId`, `likes`, `comments`, or timestamps are rejected (`400 UNSUPPORTED_POST_FIELD`).
5. **Failure & compensating cleanup:**
   - Missing Cloudinary env vars → `503 CLOUDINARY_NOT_CONFIGURED` (no DB write).
   - Cloudinary upload error → `502 CLOUDINARY_UPLOAD_FAILED` (no DB write).
   - MongoDB write fails **after** Cloudinary upload succeeds → attempts best-effort `cloudinary.uploader.destroy(publicId)` to prevent orphan files; cleanup errors are logged safely without exposing secrets and never mask the original DB error.

---

## 3. Image Transformations

Uploaded to controlled folder `postearn/posts` with:
- `{ width: 1280, height: 1280, crop: 'limit' }`
- `{ quality: 'auto:good', fetch_format: 'auto' }`
- `allowed_formats: ['jpg', 'jpeg', 'png', 'webp']`
- Only `secure_url` and `public_id` stored in MongoDB; API responses return `image: { url }` (keeping `publicId` internal).
