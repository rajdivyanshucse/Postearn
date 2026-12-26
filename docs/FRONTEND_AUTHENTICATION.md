# Postearn — Frontend Authentication Architecture & Implementation

> **Implemented in Phase 6:** React 19 + Vite (JavaScript/JSX only), React Router 7, Axios (`withCredentials: true`), CSS Modules + global CSS custom properties.  
> **No Redux. No TypeScript. No Tailwind CSS. No UI component libraries. Zero JWTs stored in `localStorage` or `sessionStorage`.**

---

## 1. File Map

| File | Responsibility |
| :--- | :--- |
| `frontend/src/utils/authValidation.js` | Client-side validation matching backend `authValidators.js` (`validateLoginForm`, `validateSignupForm`, `getPasswordChecks`, `RESERVED_USERNAMES`) |
| `frontend/src/services/api.js` | Shared Axios instance (`baseURL: VITE_API_BASE_URL \|\| '/api'`, `withCredentials: true`, `X-Requested-With: XMLHttpRequest`), in-memory CSRF token store, deduplicated `fetchCsrfToken`, request interceptor attaching `X-CSRF-Token`, single-retry response interceptor on `INVALID_CSRF_TOKEN`, `extractApiError` |
| `frontend/src/services/authService.js` | Thin wrappers matching exact backend contract (`getCsrfToken`, `registerRequest`, `loginRequest`, `getMeRequest`, `logoutRequest`) |
| `frontend/src/context/AuthContext.jsx` | React Context managing `user`, `isAuthenticated`, `isLoading`, `sessionNotice`, `login()`, `register()`, `logout()`, `refreshUser()`, `clearSessionNotice()` with duplicate-call guards |
| `frontend/src/components/common/LoadingScreen.jsx` | Accessible spinner screen shown while `/api/auth/me` restores session |
| `frontend/src/components/auth/PasswordInput.jsx` | Accessible password field with show/hide visibility toggle (`aria-pressed`) |
| `frontend/src/components/auth/AuthForm.jsx` | `AuthForm`, `AuthField`, `AuthAlert`, `PasswordChecklist` scoped with CSS Modules |
| `frontend/src/components/auth/ProtectedRoute.jsx` | Blocks unauthenticated access, waits for `isLoading`, redirects to `/login` preserving `state.from` |
| `frontend/src/components/auth/GuestRoute.jsx` | Redirects authenticated users away from `/login` and `/signup` to safe intended target or `/` |
| `frontend/src/layouts/AuthLayout.jsx` | Responsive split desktop (`>= 1024px`) / centered tablet & mobile auth layout |
| `frontend/src/pages/Login.jsx` | `/login` page (email/username + password) |
| `frontend/src/pages/Signup.jsx` | `/signup` page (name, username, email, password, confirm password, live checklist) |
| `frontend/src/pages/FeedPlaceholder.jsx` | Protected placeholder at `/` displaying authenticated user info and Logout button |

---

## 2. Exact Backend Contract Alignment

| Action | Request | Expected Response | Frontend Handling |
| :--- | :--- | :--- | :--- |
| CSRF fetch | `GET /api/auth/csrf-token` | `{ success, data: { csrfToken } }` + `postearn_csrf` cookie | Stored strictly in module memory |
| Register | `POST /api/auth/register` (`{ name, username, email, password }`) + `X-CSRF-Token` | `201` `{ success, message, data: { user, csrfToken } }` + HttpOnly cookie | Sets `user` in `AuthContext`, updates rotated `csrfToken`, redirects to `/` |
| Login | `POST /api/auth/login` (`{ identifier, password }`) + `X-CSRF-Token` | `200` `{ success, message, data: { user, csrfToken } }` + HttpOnly cookie | Sets `user`, updates rotated `csrfToken`, redirects to preserved `state.from` or `/` |
| Restore session | `GET /api/auth/me` | `200` `{ success, data: { user } }` (or `401`) | Runs once on app mount; `TOKEN_EXPIRED` sets a friendly login banner notice |
| Logout | `POST /api/auth/logout` + `X-CSRF-Token` | `200` `{ success, message, data: { csrfToken } }` (clears HttpOnly cookie) | Clears `user`, updates rotated `csrfToken`, navigates to `/login`. **On network/API error**, keeps user state and displays error (never fakes logout success). |

---

## 3. CSRF Token Handling (No Infinite Loops)

1. `csrfToken` lives purely in memory inside `api.js` (never written to `localStorage` or `sessionStorage`).
2. Before any mutating request (`POST`, `PUT`, `PATCH`, `DELETE`), the request interceptor calls `fetchCsrfToken(false)` (deduplicated via `csrfFetchPromise` so concurrent requests trigger only one GET).
3. The token is attached as `X-CSRF-Token`.
4. Whenever any API response includes `data.csrfToken` (after `register`, `login`, or `logout`), the response interceptor immediately replaces the in-memory token with the rotated token.
5. If the backend responds with `403` and `error.code === 'INVALID_CSRF_TOKEN'`, the response interceptor sets `originalRequest._csrfRetried = true`, refreshes the token once via `fetchCsrfToken(true)`, and retries **at most once**. A second failure rejects cleanly without looping.

---

## 4. Session Restoration & Route Guards

- On mount, `AuthProvider` runs `refreshUser()` once (guarded by `hasRestoredRef` against React 19 `StrictMode` double-invocation and `refreshPromiseRef` against overlapping calls).
- While `isLoading === true`, both `ProtectedRoute` and `GuestRoute` render `LoadingScreen` — protected content never flashes before auth state resolves.
- `ProtectedRoute` redirects guests to `/login` with `state={{ from: location }}`.
- `GuestRoute` and `Login` validate redirect destinations to ensure they are relative same-origin paths (blocking open-redirect targets like `//evil.com` or loops back to `/login`/`/signup`).
- `authBusyRef` inside `AuthContext` prevents duplicate concurrent login/register/logout submissions.

---

## 5. Security & Design Notes

- **Zero web storage usage:** Neither JWT nor CSRF tokens touch `localStorage` or `sessionStorage`.
- **Responsive design:** Desktop split layout (`>= 1024px`) collapses to a centered card with mobile brand logo on tablet (`768px–1023px`) and compact full-width inputs (`16px` font to prevent iOS zoom, `44px` height) on mobile (`< 768px`).
- **TaskPlanet reference:** Still unavailable in the workspace; styling follows our provisional Phase 2 `tokens.css` system.
