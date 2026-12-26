# Postearn — Backend Authentication Implementation

> **Implemented in Phase 5:** Complete backend authentication system using Express 5, Mongoose 9 (`User` model / `users` collection only), `bcrypt` (`6.0.0`), `jsonwebtoken` (`9.0.3`), `cookie-parser`, and `express-rate-limit`.  
> **Database Constraint:** Strictly **two** collections remain (`users` and `posts`). No sessions, refresh tokens, or OTP collections exist.

---

## 1. File Map

| File | Responsibility |
| :--- | :--- |
| `backend/src/utils/appError.js` | Structured `AppError(message, statusCode, code, details)` class |
| `backend/src/utils/tokenUtils.js` | JWT signing & strict verification (`HS256`, `issuer`, `audience`, `ObjectId` subject check, `TOKEN_EXPIRED` / `INVALID_TOKEN` mapping) |
| `backend/src/utils/cookieUtils.js` | Centralized `postearn_token` (HttpOnly) & `postearn_csrf` cookie options, setters, clearers, and CSPRNG token generator |
| `backend/src/utils/authValidators.js` | Strict registration (`name`, `username`, `email`, strong `password`) & login (`identifier`/`email`/`username`, `password`) validation |
| `backend/src/middleware/csrfMiddleware.js` | `validateOrigin` (allowlist Origin/Referer check) & `verifyCsrfToken` (double-submit cookie + `crypto.timingSafeEqual`) |
| `backend/src/middleware/authMiddleware.js` | `requireAuth` middleware reading JWT exclusively from HttpOnly cookie, verifying signature/exp, loading fresh `User`, clearing stale cookies |
| `backend/src/middleware/rateLimitMiddleware.js` | `registerLimiter` (`10 / 15m`) & `loginLimiter` (`8 failed / 15m`, `skipSuccessfulRequests: true`) |
| `backend/src/services/authService.js` | `sanitizeUser`, `registerUser`, `loginUser` (dummy bcrypt compare for timing-safe generic `401`) |
| `backend/src/controllers/authController.js` | Thin HTTP handlers for `csrf-token`, `register`, `login`, `me`, and `logout` |
| `backend/src/routes/authRoutes.js` | Route mounting with Origin, CSRF, rate-limit, and auth guards (`createAuthRouter` factory for isolated testing) |

---

## 2. Implemented Endpoints

| Method | Path | Protection | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/csrf-token` | Public | Sets readable `postearn_csrf` cookie & returns `{ csrfToken }` |
| `POST` | `/api/auth/register` | `validateOrigin` + `verifyCsrfToken` + `registerLimiter` | Creates user with `bcrypt` hash (12 rounds default), sets HttpOnly JWT cookie, rotates CSRF cookie, returns `{ user, csrfToken }` (`201`) |
| `POST` | `/api/auth/login` | `validateOrigin` + `verifyCsrfToken` + `loginLimiter` | Accepts `email`, `username`, or `identifier` + `password`; compares with `bcrypt`; sets HttpOnly JWT cookie; rotates CSRF cookie; returns `{ user, csrfToken }` (`200`) |
| `GET` | `/api/auth/me` | `requireAuth` | Verifies HttpOnly JWT cookie & returns sanitized `{ user }` (`200` or `401`) |
| `POST` | `/api/auth/logout` | `validateOrigin` + `verifyCsrfToken` | Clears `postearn_token` with matching options & rotates `postearn_csrf` (`200`) |

---

## 3. JWT & Cookie Lifecycle

- **Cookie Name:** `postearn_token`
- **JWT Payload:** `{ sub: "<userId>" }` only — no email, password, or sensitive claims.
- **Signing Options:** `HS256`, `expiresIn: env.jwtExpiresIn` (default `'7d'`), `issuer: 'postearn-api'`, `audience: 'postearn-web'`.
- **Secret Validation:** Fails immediately if `JWT_SECRET` is missing; enforces `>= 32` characters when `NODE_ENV=production`.
- **Cookie Flags:**
  - `httpOnly: true` (never readable by client JS; never returned in JSON; never stored in `localStorage`/`sessionStorage`)
  - `sameSite: 'lax'` (works first-party through Vite dev proxy and Vercel `/api` rewrite proxy)
  - `secure: env.isProduction` (`true` in production HTTPS)
  - `path: '/'` (and optional `COOKIE_DOMAIN` left blank by default so cookies bind to the frontend origin)
- **Logout / Invalidation:** `clearAuthCookie` passes identical `path`, `sameSite`, `secure`, `httpOnly` (and `domain` if set) options so browsers remove the cookie reliably.

---

## 4. CSRF & Origin Protection Strategy

State-changing auth requests (`POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`) enforce **two independent checks** beyond `SameSite=Lax` and CORS:

1. **Origin / Referer Validation (`validateOrigin`):**
   - Extracts `Origin` (falling back to `new URL(Referer).origin`).
   - Rejects missing or unlisted origins with `403 UNTRUSTED_ORIGIN`.
   - Local dev origin (`http://localhost:5173`) is allowed explicitly via `FRONTEND_URL` — never wildcard `*`.
2. **Double-Submit CSRF Token (`verifyCsrfToken`):**
   - Client calls `GET /api/auth/csrf-token` (with `withCredentials: true`) → backend sets `postearn_csrf` cookie (`httpOnly: false`, `sameSite: 'lax'`, `secure` in prod) and returns `{ data: { csrfToken } }`.
   - Client sends `X-CSRF-Token: <csrfToken>` header on every mutating request (`POST`, `PUT`, `PATCH`, `DELETE`).
   - Backend validates both cookie and header are 64-char hex strings and match via **`crypto.timingSafeEqual`**. Missing/mismatched tokens return `403 INVALID_CSRF_TOKEN`.
   - Token rotates on register, login, and logout.

> **Frontend Integration Guide (for future Phase):** Fetch `/api/auth/csrf-token` once on app boot (and update the in-memory CSRF token from `register`, `login`, and `logout` responses), attaching `X-CSRF-Token` automatically via an Axios request interceptor alongside `withCredentials: true`.

---

## 5. Password & Rate-Limiting Policy

- **Registration Password Rules:** `8–72` chars (respects bcrypt's 72-byte ceiling), requires at least 1 uppercase letter, 1 lowercase letter, and 1 number.
- **Hashing:** `bcrypt.hash(password, env.bcryptRounds)` (default `12`, minimum `10`).
- **Login Query:** Explicitly calls `.select('+password')` because `User.password` uses `select: false`.
- **Generic Failure:** Unknown users execute a dummy `bcrypt.compare` before returning the exact same `401 INVALID_CREDENTIALS` message (`"Invalid credentials."`) as wrong passwords.
- **Rate Limits:**
  - `registerLimiter`: `10` requests per `15` minutes per IP (`429 RATE_LIMIT_EXCEEDED`).
  - `loginLimiter`: `8` **failed** login attempts per `15` minutes per IP (`skipSuccessfulRequests: true`).

---

## 6. Local Verification Commands

```bash
cd backend
npm test           # Runs all 37 unit & isolated HTTP tests (node:test)
npm audit --omit=dev
```

For manual `curl` smoke tests against a live server connected to Atlas:

```bash
# 1. Fetch CSRF token & save cookies
curl -i -c cookies.txt -H "Origin: http://localhost:5173" http://localhost:5000/api/auth/csrf-token

# 2. Register (substitute <CSRF_TOKEN> from step 1)
curl -i -b cookies.txt -c cookies.txt -X POST \
  -H "Origin: http://localhost:5173" \
  -H "Content-Type: application/json" \
  -H "X-CSRF-Token: <CSRF_TOKEN>" \
  -d '{"name":"Test User","username":"test_user","email":"test@example.com","password":"Password1"}' \
  http://localhost:5000/api/auth/register

# 3. Verify /me
curl -i -b cookies.txt http://localhost:5000/api/auth/me

# 4. Logout (substitute rotated <CSRF_TOKEN> from step 2)
curl -i -b cookies.txt -c cookies.txt -X POST \
  -H "Origin: http://localhost:5173" \
  -H "X-CSRF-Token: <CSRF_TOKEN>" \
  http://localhost:5000/api/auth/logout
```
