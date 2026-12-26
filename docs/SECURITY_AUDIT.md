# Postearn — Security Audit (Phase 18)

> **Scope:** Full backend, frontend, dependency, and repository-hygiene audit of the existing Postearn implementation. Zero new features, zero schema/collection changes, zero auth-architecture changes.  
> **Verification Disclosure:** All automated tests run against isolated in-memory Mongoose stubs / mocked Cloudinary / mocked Axios with the real Express app, JWT, CSRF, Origin, Helmet, CORS, and validator middleware. **Live MongoDB Atlas**, **real Cloudinary**, and **interactive Chrome browser QA** were **not executed** in this audit.

---

## 1. Security Findings Register

| ID | Issue Identified | Severity | Affected File(s) | Fixed? | Change Made | Verification | Remaining Limitations |
| :--- | :--- | :---: | :--- | :---: | :--- | :--- | :--- |
| **SEC-01** | Production 5xx errors masked `message` & `details`, but still exposed internal config error codes `JWT_CONFIG_MISSING` and `JWT_CONFIG_WEAK`. | **Medium** | `backend/src/middleware/errorHandler.js` | **Yes** | Mapped `JWT_CONFIG_MISSING` / `JWT_CONFIG_WEAK` to `INTERNAL_SERVER_ERROR` when `env.isProduction && statusCode >= 500`. | Code review + full backend test suite (`npm test`). | Other documented codes (`CLOUDINARY_NOT_CONFIGURED`, `CLOUDINARY_UPLOAD_FAILED`) remain intentionally surfaced for operational clarity. |
| **SEC-02** | `normalizeUsernameParam` did not cap parameter length before querying MongoDB (`GET /api/profiles/:username`). | **Low** | `backend/src/utils/profileValidators.js` | **Yes** | Added `username.length > 64` guard returning `400 INVALID_USERNAME`. | Code review + `profile.test.js`. | Still wider than max valid username (`30`) so legitimate lookups are unaffected. |
| **SEC-03** | Pagination `page` parameter had no upper cap in search, comments, and follow-list validators (risk of huge `.skip()` / `$slice` offsets such as `page=9999999999`). | **Medium** | `backend/src/utils/searchValidators.js`, `followValidators.js`, `postValidators.js` | **Yes** | Added `MAX_*_PAGE = 1000` check returning `400 INVALID_PAGE`. | Code review + full backend test suite. | Search/comments/follow lists beyond page 1000 are rejected; feed uses keyset cursor pagination with no skip. |
| **SEC-04** | `backend/tests/post.test.js` did not isolate `CLOUDINARY_*` env vars during the `503 CLOUDINARY_NOT_CONFIGURED` unit test; once `backend/.env` existed locally, the test attempted a real Cloudinary call and failed. | **Medium (Test Hygiene / Secret Safety)** | `backend/tests/post.test.js` | **Yes** | Temporarily cleared and restored `process.env.CLOUDINARY_*` and `env.cloudinary.*` inside `try/finally` for that test without weakening the assertion. | Verified with `npm test` (`post.test.js` now hermetic). | Real Cloudinary integration still requires dedicated staging/manual QA. |
| **SEC-05** | `backend/.env.example` and `frontend/.env.example` show **deleted (`D`)** in the working tree while local `backend/.env` and `frontend/.env` now exist (likely renamed locally by the owner). | **Low (Repo Hygiene)** | `backend/.env.example`, `frontend/.env.example` | **Flagged (not auto-reverted)** | Left working tree `.env` files untouched and confirmed both are ignored by `.gitignore:9:**/.env`. | Verified via `git check-ignore -v backend/.env frontend/.env` and `git status --short`. | Project owner should restore `.env.example` templates before committing (`git checkout -- backend/.env.example frontend/.env.example`) so deployment docs stay accurate. |
| **SEC-06** | `AuthContext.refreshUser()` cleared `user` (`setUser(null)`) even on non-`401` transient network/500 errors, contradicting its inline comment and risking spurious UI logout. | **Low (Reliability)** | `frontend/src/context/AuthContext.jsx` | **Yes** | Removed `setUser(null)` on non-`401` refresh failures while preserving `setUser(null)` on `401`. | Code review + full frontend Vitest suite. | Initial mount starts with `user = null`, so unauthenticated users are still safely redirected. |
| **SEC-07** | Development-only npm advisories in `nodemon >=3.1.12` → `minimatch 7.0.0 - 11.0.7` (`GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4`). | **Moderate (Dev-Only)** | `backend/package.json` (`devDependencies`) | **Deferred (No `--force`)** | Left unforced; `nodemon` is never bundled or executed in production (`npm audit --omit=dev` = `0`). | Verified via `npm audit --omit=dev` (`0`) and `npm audit` (`2 moderate`). | Revisit when `nodemon` releases a patched version. |
| **SEC-08** | Public `GET /api/health` includes `environment` and `uptime`. | **Informational** | `backend/src/routes/healthRoutes.js` | **Accepted** | Kept existing API contract intact; contains no secrets or DB URI. | Code review. | Acceptable for Render health checks. |

---

## 2. Verified Security Controls (No Changes Needed)

- **JWT & Cookies:** `HS256` explicitly pinned on `sign` & `verify`; `issuer` (`postearn-api`) & `audience` (`postearn-web`) verified; `32+` char secret enforced in production; `HttpOnly`, `SameSite: 'lax'`, `Secure` in production, `path: '/'`, consistent clear options; JWT never returned in JSON or stored in `localStorage`/`sessionStorage`.
- **Password Security & Enumeration:** `bcrypt` (default `12` rounds, min `10`), `password` has `select: false` + `toJSON`/`toObject` strip transforms, generic `"Invalid credentials."` with dummy `bcrypt.compare` timing protection for unknown users, `loginLimiter` (`8 failed / 15m`) & `registerLimiter` (`10 / 15m`).
- **CSRF & Origin:** Double-submit 64-hex token verified via `crypto.timingSafeEqual`; `Origin`/`Referer` strictly validated against `env.allowedOrigins`; Axios stores CSRF token strictly in memory with single-retry guard (`_csrfRetried`).
- **CORS & Headers:** `helmet()` enabled globally; explicit CORS allowlist (never `*`) with `credentials: true`; `trust proxy` enabled in production.
- **NoSQL Injection & Mass Assignment:** Strict field allowlists on register/login/profile/post-create/post-edit/comment/follow; `typeof === 'string'` checks reject object operators like `{ $ne: '' }`; `escapeRegex()` neutralizes all regex metacharacters in search; ObjectIds validated before queries.
- **Image Uploads:** Origin/CSRF/auth run **before** `multer` memory buffering; `5 MB` cap, `files: 1`, `fields: 10`, `fieldSize: 64 KB`; MIME + magic-byte signature verification (JPEG/PNG/WebP); compensating Cloudinary delete on DB save failure; DB-first delete on post deletion; `publicId` omitted from public API responses.
- **Frontend XSS & Storage:** Zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function`, or `target="_blank"`; zero JWT/token writes to `localStorage`/`sessionStorage`; only test assertions/cleanup reference Web Storage.
- **Secret & Git Hygiene:** `backend/.env` and `frontend/.env` are confirmed ignored by `.gitignore:9:**/.env`; no secret values were printed or committed.

---

## 3. Theoretical / Future-Scale Risks (Not Exploitable at Current Scope)

- **In-memory rate limiting:** `express-rate-limit` default store is per-process. Multi-instance horizontal scaling would require a shared Redis store.
- **Double-submit CSRF on subdomains:** If untrusted sibling subdomains exist under a shared parent domain, cookie-tossing could weaken double-submit CSRF. Same-origin `/api` proxy on Vercel avoids cross-site cookie issues.
- **No server-side JWT revocation list:** By approved 2-collection design, logout clears the HttpOnly cookie without a `sessions`/blocklist collection.
