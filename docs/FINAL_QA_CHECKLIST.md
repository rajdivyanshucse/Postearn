# Postearn — Final Manual QA Checklist (Phase 19)

> Use this checklist once MongoDB Atlas Network Access allows your IP address and both `backend/` and `frontend/` are running locally (or after Phase 20 deployment).

---

## 1. Pre-Flight & Database Checks
- [ ] Add current IP (and Render outbound IPs / `0.0.0.0/0` only if temporary testing) in **MongoDB Atlas → Network Access**.
- [ ] Confirm `GET /api/health` returns `200 OK` with `"database": "connected"`.
- [ ] Confirm MongoDB Atlas contains **strictly two** application collections: `users` and `posts`.
- [ ] Confirm unique indexes on `users.email` and `users.username`, plus compound indexes `{ createdAt: -1, _id: -1 }` and `{ author: 1, createdAt: -1 }` on `posts`.
- [ ] Confirm `backend/.env` and `frontend/.env` are NOT tracked by Git (`git status`).

## 2. Authentication & Session Flow
- [ ] Register **User A** and **User B**; confirm `postearn_token` cookie is `HttpOnly` (not visible in `document.cookie`, nothing in `localStorage`/`sessionStorage`).
- [ ] Verify duplicate email/username registration returns `409` with clear inline errors.
- [ ] Log in with email and with username; verify generic error on wrong password.
- [ ] Refresh browser on `/`, `/profile/:username`, `/search`, `/posts/:postId` — confirm session persists.
- [ ] Log out; confirm `/`, `/profile/:username`, `/search`, and `/posts/:postId` redirect to `/login`.

## 3. Core End-to-End Workflows (Two Accounts)
- [ ] Edit User A's profile (`name`, `username`, `bio`) and verify redirect + navbar/AuthContext update.
- [ ] Create a **text-only** post, an **image-only** PNG post, and a **text + JPEG/WebP** post; verify immediate prepend on `Newest`.
- [ ] Upload an unsupported file (`.svg`/`.pdf`) and oversized file (`> 5 MB`) — confirm rejection without clearing text.
- [ ] Test Feed toolbar: `Newest`, `Oldest`, `Most liked` × `All posts`, `Text posts`, `Image posts`; confirm text+image posts appear in both `Text` and `Image`.
- [ ] Click `Load More` across multiple pages with zero duplicates.
- [ ] Like and unlike a post; verify immediate UI toggle and persisted count after page refresh.
- [ ] As User B, comment on User A's post; confirm User A **does not** see Delete on User B's comment (and API returns `403`).
- [ ] As User B, delete own comment via inline `Confirm`; verify count decrements.
- [ ] As User A, follow User B; verify both `Followers`/`Following` counts update in Atlas and `FollowListModal` displays entries cleanly.
- [ ] Search for User B (`People` tab) and post keyword (`Posts` tab); verify regex characters (`C++`, `.*`) do not break search and image-only posts do not match text queries.
- [ ] Open shared link `/posts/:postId`; test `Share` button (Web Share / copy-link fallback).
- [ ] As User B, confirm `Post actions` menu is hidden on User A's post (and API `PATCH`/`DELETE` return `403`).
- [ ] As User A, edit own post text (confirm image preserved), then delete own image post and verify the asset is removed from Cloudinary.

## 4. Responsive & Accessibility Browser Audit (`360px`, `390px`, `768px`, `1024px`, `1440px`)
- [ ] Zero unintended horizontal scrolling across all 5 widths.
- [ ] Header at `360px`: icon mark + `Search` + `Profile` + `Log Out` fit without clipping or overlap.
- [ ] Forms, selects, and textareas do not trigger iOS auto-zoom (`font-size: 16px` on mobile).
- [ ] Images scale cleanly (`object-fit: cover`) without distortion.
- [ ] `FollowListModal` fits within viewport and closes on `Escape` and backdrop click.
- [ ] All interactive controls (`Like`, `Comments`, `Share`, `Post actions`, nav links, retry buttons) are comfortable to tap (`>= 44px` on mobile).
- [ ] Zero console errors, zero unexpected `4xx`/`5xx` network requests, visible keyboard focus rings.
