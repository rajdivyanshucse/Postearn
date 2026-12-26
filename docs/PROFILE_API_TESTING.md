# Postearn — Phase 7 Profile API & UI Testing Report

> **Honesty Rule:** Every result below reflects actually executed checks. Live MongoDB Atlas and interactive browser checks are reported honestly as **Not Executed / Blocked**.

---

## 1. Backend Automated Tests (`backend/tests/profile.test.js`)

- **Command:** `cd backend && npm test`
- **Result:** **`47 / 47` passed** across 6 suites (`0` failed, `0` skipped, `6.0s`) — includes `10` new profile API tests (`16` auth + `21` database + `10` profile).
- **Type:** Isolated HTTP tests using real Express app, real JWT cookies, real CSRF middleware, real Mongoose `User` validation, and an in-memory `User` store stub.

| # | Test Case | Status |
| :-: | :--- | :---: |
| 1 | Strictly two Mongoose models (`Post`, `User`) | ✅ Passed |
| 2 | Fetch existing public profile with normalized username, no sensitive fields or raw arrays | ✅ Passed |
| 3 | Fetch nonexistent profile (`404 USER_NOT_FOUND`) | ✅ Passed |
| 4 | Unauthenticated access rejected (`401`) on `GET /:username`, `GET /me`, `PATCH /me` | ✅ Passed |
| 5 | Fetch own profile (`GET /api/profiles/me`) excludes `password`, `publicId`, `followers[]`, `following[]` | ✅ Passed |
| 6 | Update allowed fields (`name`, `username`, `bio`) with normalization | ✅ Passed |
| 7 | Reject invalid `name`, invalid/reserved `username`, and `bio > 200` chars (`400`) | ✅ Passed |
| 8 | Reject duplicate username (`409 DUPLICATE_USERNAME`) | ✅ Passed |
| 9 | Reject empty payload (`400 EMPTY_PROFILE_UPDATE`) and protected/unsupported fields (`email`, `password`, `followers`, `following`, `profileImage`) (`400 UNSUPPORTED_PROFILE_FIELD`) | ✅ Passed |
| 10 | Enforce CSRF token on `PATCH /api/profiles/me` (`403 INVALID_CSRF_TOKEN`) | ✅ Passed |

---

## 2. Frontend Automated Tests (`frontend/src/tests/profile.test.jsx`)

- **Command:** `cd frontend && npm test`
- **Result:** **`21 / 21` passed** across 2 files (`0` failed, `0` skipped, `21.84s`) — includes `8` new profile UI tests + `13` existing auth tests.

| # | Test Case | Status |
| :-: | :--- | :---: |
| 1 | Own profile renders with `Edit Profile` button and Posts placeholder | ✅ Passed |
| 2 | Another user's profile renders without `Edit Profile` button or follow controls | ✅ Passed |
| 3 | Nonexistent user renders `"User not found"` state | ✅ Passed |
| 4 | Network/API error renders retry state and recovers on click | ✅ Passed |
| 5 | Edit Profile pre-fills current values, locks read-only email, validates client-side | ✅ Passed |
| 6 | Successful update calls `PATCH /api/profiles/me`, refreshes `AuthContext`, redirects to updated route with success banner | ✅ Passed |
| 7 | Duplicate username (`409`) error displays inline and in banner | ✅ Passed |
| 8 | Cancel button navigates back to user's profile without saving | ✅ Passed |

---

## 3. Production Build

- **Command:** `cd frontend && npm run build`
- **Result:** ✅ Passed in `5.25s` (`126` modules transformed; CSS `20.88 kB`, JS `359.06 kB`).

---

## 4. Not Executed in This Environment

- **Live MongoDB Atlas integration tests:** Not executed (`backend/.env` with `MONGODB_URI` is not present).
- **Manual interactive Chrome verification:** Not executed (Chrome remote debugging `DevToolsActivePort` was unavailable in Phase 6).
