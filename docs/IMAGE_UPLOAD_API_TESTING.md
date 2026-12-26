# Postearn — Phase 9 Image Upload Testing Report

> **Honesty Rule:** Automated tests mock Cloudinary and MongoDB persistence — **no real Cloudinary API calls** and **no live MongoDB Atlas writes** were executed in this environment.

---

## 1. Backend Automated Tests (`backend/tests/post.test.js`)

- **Command:** `cd backend && npm test`
- **Result:** **`62 / 62` passed** across 7 suites (`0` failed, `0` skipped, `11.55s`) — includes `15` Phase 9 post/image tests alongside `16` auth, `21` DB, and `10` profile tests.

| # | Test Case | Status |
| :-: | :--- | :---: |
| 1 | Strictly two Mongoose models (`Post`, `User`) | ✅ Passed |
| 2 | Unconfigured Cloudinary fails safely with `503 CLOUDINARY_NOT_CONFIGURED` | ✅ Passed |
| 3 | Text-only JSON post creation regression (`201`) | ✅ Passed |
| 4 | Image-only multipart creation for JPEG, PNG, and WebP (`201`, stores `publicId` internally, hides `publicId` from response) | ✅ Passed |
| 5 | Text + image multipart creation (`201`) | ✅ Passed |
| 6 | Unauthenticated multipart upload rejected (`401`) **before** upload | ✅ Passed |
| 7 | Empty post (no text, no image), non-string, and `>1000`-char rejected (`400`) | ✅ Passed |
| 8 | Unsupported formats (SVG, PDF, text) rejected (`415 UNSUPPORTED_IMAGE_TYPE`) | ✅ Passed |
| 9 | Oversized image (`> 5 MB`) rejected (`413 IMAGE_TOO_LARGE`) | ✅ Passed |
| 10 | Spoofed MIME (text claiming JPEG) and mismatched bytes (PNG claiming JPEG) rejected (`415 INVALID_IMAGE_SIGNATURE`) | ✅ Passed |
| 11 | Unexpected upload field name rejected (`400 INVALID_UPLOAD`) | ✅ Passed |
| 12 | Injection of `author`, `userId`, `likes`, `comments`, `image`, `imageUrl`, `publicId` rejected (`400 UNSUPPORTED_POST_FIELD`) | ✅ Passed |
| 13 | Cloudinary upload failure (`502`) creates zero posts | ✅ Passed |
| 14 | MongoDB save failure after upload triggers `deleteImage(publicId)` cleanup and handles cleanup error safely | ✅ Passed |
| 15 | CSRF (`403 INVALID_CSRF_TOKEN`) & Origin (`403`) enforced on multipart upload against real `app` | ✅ Passed |

---

## 2. Frontend Automated Tests (`frontend/src/tests/postComposer.test.jsx`)

- **Command:** `cd frontend && npm test`
- **Result:** **`29 / 29` passed** across 3 files (`0` failed, `0` skipped, `21.53s`) — includes `8` Phase 9 composer tests alongside `13` auth and `8` profile tests.

| # | Test Case | Status |
| :-: | :--- | :---: |
| 1 | Empty & whitespace-only composer disables `Post` button | ✅ Passed |
| 2 | `> 1000` chars disables `Post` button | ✅ Passed |
| 3 | Image selection shows preview (`createObjectURL`); removal revokes URL (`revokeObjectURL`) and resets state | ✅ Passed |
| 4 | Invalid file type (`svg`) and oversized image (`> 5 MB`) rejected with alert (`applyAccept: false`) | ✅ Passed |
| 5 | Text-only JSON submission regression, loading state, duplicate-click guard, clear-only-on-success | ✅ Passed |
| 6 | Image-only submission sends `FormData` with `image` only and revokes preview on success | ✅ Passed |
| 7 | Failed submission preserves **both** text and selected image with zero false success | ✅ Passed |
| 8 | Text + image submission sends both in `FormData` and renders returned image + text in `"Recently created"` | ✅ Passed |

---

## 3. Build & Dependency Audit

- **Frontend build:** `cd frontend && npm run build` → ✅ Passed in `6.42s` (`130` modules).
- **Backend production audit:** `cd backend && npm audit --omit=dev` → ✅ `found 0 vulnerabilities` (with `multer` added).

---

## 4. Not Executed in This Environment

- **Real Cloudinary upload/delete test:** Not executed (no live credentials configured in `backend/.env`).
- **Live MongoDB Atlas persistence:** Not executed (`backend/.env` with `MONGODB_URI` absent).
- **Interactive Chrome visual QA:** Not executed (`DevToolsActivePort` unavailable).
