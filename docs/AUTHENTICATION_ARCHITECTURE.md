# Postearn — Authentication Architecture

> **Status:** Architectural blueprint (Phase 3). **Full authentication endpoints and middleware are NOT implemented yet** (scheduled for Phase 6).

---

## 1. Core Decisions

- **Token format:** Signed JSON Web Token (JWT) containing minimal claims (`sub` / `userId`, `iat`, `exp`). Never embed passwords, emails, or sensitive fields in the payload.
- **Storage mechanism:** **HttpOnly cookie** set exclusively by the backend (`Set-Cookie`).
  - ❌ **Forbidden:** Never store JWTs in `localStorage`, `sessionStorage`, or readable JS globals.
  - Protects session credentials from exfiltration via XSS attacks.
- **Credentialed requests:** Frontend Axios instance (`frontend/src/services/api.js`) sets `withCredentials: true` and `X-Requested-With: XMLHttpRequest`.

---

## 2. Cookie Attributes

Planned cookie name: `postearn_token` (finalized in Phase 6).

| Attribute | Development (`localhost`) | Production (via Same-Origin `/api` Proxy) | Purpose |
| :--- | :--- | :--- | :--- |
| `httpOnly` | `true` | `true` | Blocks `document.cookie` JS access |
| `secure` | `false` (HTTP localhost) | `true` (HTTPS only) | Prevents transmission over plaintext HTTP |
| `sameSite` | `'lax'` | `'lax'` (same-origin proxy) | Strong CSRF mitigation while allowing normal navigation |
| `path` | `'/'` | `'/'` | Sent across all `/api` routes |
| `maxAge` | Configurable (e.g., `7d` / `24h`) | Same | Aligned with JWT `exp` |

> **Why Same-Origin Proxy Matters:** Modern browsers increasingly block or restrict third-party (`SameSite=None`) cookies across distinct domains like `*.vercel.app` and `*.onrender.com`. Routing browser API requests through a **Vercel `/api` rewrite proxy** makes cookies **first-party** on the frontend origin so `SameSite=Lax; Secure; HttpOnly` works reliably across Chrome, Safari, Edge, and Firefox.

---

## 3. CORS Configuration

- Implemented in `backend/src/app.js`:
  - `origin`: Explicit allowlist parsed from `FRONTEND_URL` (comma-separated, trailing slashes stripped). **Never `*`.**
  - `credentials: true` so browsers accept `Set-Cookie` and send cookies on credentialed requests.
  - `allowedHeaders`: `['Content-Type', 'X-Requested-With']`.
  - `methods`: `['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']`.
  - Unrecognized origins receive `403 CORS_ORIGIN_DENIED`.

---

## 4. CSRF Protection & Origin Validation Design (Planned for Phase 6)

Because browsers automatically attach cookies to requests, **defense-in-depth CSRF protection** is required for every state-changing method (`POST`, `PUT`, `PATCH`, `DELETE`):

1. **`SameSite=Lax` cookie policy** (first-party via Vercel `/api` proxy) prevents cross-site POST form submissions from carrying the cookie.
2. **Strict `Origin` / `Referer` validation middleware** on state-changing routes: verify the request's `Origin` (or `Referer` origin fallback) matches an entry in `env.allowedOrigins` (or configured frontend origin header). Reject mismatches with `403 CSRF_ORIGIN_MISMATCH`.
3. **Custom header check (`X-Requested-With: XMLHttpRequest`)**: sent automatically by our Axios instance (`api.js`). Simple HTML form CSRF attacks cannot attach custom headers.
4. **Content-Type enforcement**: JSON API endpoints reject unexpected form content types; upload endpoints allow `multipart/form-data` only with Origin + custom header checks.

*(Note: When Vercel proxies `/api/*` to Render, verify in Phase 19 how `Origin` and `Host` headers are forwarded so Origin validation checks the frontend origin accurately.)*

---

## 5. Planned Session Lifecycle Flow

```mermaid
sequenceDiagram
    actor User
    participant FE as React App (Vercel / localhost:5173)
    participant Proxy as Vite Proxy / Vercel Rewrite (/api)
    participant API as Express Backend (Render / localhost:5000)
    participant DB as MongoDB Atlas (users)

    User->>FE: Submits login form
    FE->>Proxy: POST /api/auth/login (withCredentials, X-Requested-With)
    Proxy->>API: Forward request
    API->>DB: Verify email + bcrypt.compare(password)
    API-->>Proxy: 200 OK + Set-Cookie: HttpOnly; SameSite=Lax; Secure(prod) + { user }
    Proxy-->>FE: Forward Set-Cookie (first-party origin) + { user }
    FE->>FE: Store sanitized user object in memory (AuthContext only)

    Note over FE,API: Page Refresh / Protected Route
    FE->>Proxy: GET /api/auth/me (browser attaches HttpOnly cookie automatically)
    Proxy->>API: Forward request + Cookie
    API->>API: Verify JWT signature & exp
    API-->>FE: 200 OK { user } (or 401 -> clear AuthContext & redirect /login)

    Note over FE,API: Logout
    FE->>Proxy: POST /api/auth/logout
    API-->>FE: 200 OK + Set-Cookie clearing cookie (matching path/secure/sameSite)
    FE->>FE: Clear AuthContext & redirect /login
```

---

## 6. Security Checklist for Phase 6 Implementation

- Hash passwords with `bcrypt` (`>= 10` rounds) and set `select: false` on `password`.
- Add strict rate limiting (`express-rate-limit`) specifically on `/api/auth/login` and `/api/auth/register`.
- Return generic `"Invalid email or password"` on login failure to prevent user enumeration.
- Clear cookies using the **exact same** `path`, `httpOnly`, `secure`, and `sameSite` options used when setting them.
- Require strong `JWT_SECRET` (`>= 32` random bytes) at server boot in production; fail fast if missing.
- Never log cookies, `Set-Cookie`, passwords, or raw JWTs.
