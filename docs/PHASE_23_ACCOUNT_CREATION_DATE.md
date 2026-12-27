# Postearn V2 — Phase 23: Account Creation Date / Member Since

> **Scope:** Display each user's account creation date (`Joined 27 Dec 2026`) on public and own profile pages by reusing the existing MongoDB `User.createdAt` timestamp.

---

## 1. Source of Creation Date

- `backend/src/models/User.js` already enables Mongoose `timestamps: true`, automatically storing `createdAt` on every document in `users`.
- `backend/src/services/profileService.js` (`serializePublicProfile`) **already selects and returns `createdAt`** on both `GET /api/profiles/me` and `GET /api/profiles/:username`.
- Existing backend regression test coverage in `backend/tests/profile.test.js` confirms `createdAt` is returned while `password`, `email`, `publicId`, and raw `followers`/`following` arrays remain excluded.

## 2. Backend & Database Changes

- **Zero backend changes were required.**
- **Zero schema changes, zero new fields, zero new collections.**

## 3. Date Formatting & Timezone Behavior

Updated `formatJoinedDate()` in `frontend/src/utils/profileValidation.js`:

- Uses standard `Intl.DateTimeFormat('en-US', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).formatToParts(date)` and returns `${day} ${month} ${year}` (e.g., `27 Dec 2026`, `05 Sep 2026`, `01 Jan 2026`).
- **Why `formatToParts` + `en-US` + `UTC`?**
  - Guarantees consistent `DD MMM YYYY` format with 3-letter month names (avoiding `Sept` locale differences).
  - Guarantees deterministic UTC date rendering regardless of the viewer's local timezone or DST shifts, without altering the underlying timestamp.
- Returns `''` for missing, empty, or invalid timestamps so the UI hides the metadata cleanly instead of displaying `Invalid Date`.

## 4. Frontend Implementation

- **Profile page (`frontend/src/pages/Profile.jsx` & `Profile.module.css`):**
  - Renders a subtle inline calendar SVG icon (`15×15`, `aria-hidden="true"`, `stroke="currentColor"`) beside `Joined <time dateTime={profile.createdAt}>{joinedLabel}</time>`.
  - Applies semantic `--color-text-muted` token so both text and icon adapt cleanly across all five themes (`Light`, `Dark`, `Midnight Blue`, `Emerald`, `Sunset`).
  - Covers own profile, another user's public profile, and profiles reached from Search results or Feed author links (all route through `/profile/:username`).
  - Not added to individual post cards or comments.
  - Read-only semantic text — never styled as an editable input.

## 5. Test & Build Results

- **Backend (`npm test`):** **121 / 121 passed** (15 suites, `0` failed, `13.06s`) — zero regression.
- **Frontend (`npm test -- --run`):** **83 / 83 passed** (13 files, `0` failed, `33.18s`), including **7 new tests** in `frontend/src/tests/joinedDate.test.jsx` covering:
  - `DD MMM YYYY` UTC formatting (`27 Dec 2026`, `05 Sep 2026`, `01 Jan 2026`)
  - Missing/null/empty/invalid timestamps returning `''`
  - Own profile display with semantic `<time dateTime="...">`
  - Public profile display
  - Clean omission on missing `createdAt`
  - Clean omission on invalid `createdAt` (no `Invalid Date`)
  - Visibility across all five themes
- **Production build (`npm run build`):** **Succeeded** in `4.95s` (`153` modules, `dist/index.html 0.92 kB`, `dist/assets/index-ZFkiB4N2.css 74.18 kB`, `dist/assets/index-BI2xVjvs.js 435.44 kB`).

## 6. Remaining Limitations

- Dates render in **UTC** for cross-device consistency; users very close to UTC midnight may see the UTC calendar date rather than their local wall-clock date.
- Live visual browser QA across `360px`–`1440px` viewports and deployment of Phases 22–23 changes remain pending owner review.
