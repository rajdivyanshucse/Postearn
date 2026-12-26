# Postearn — Integration Test & QA Report (Phase 19)

> **Environment Summary:**
> - `backend/.env` and `frontend/.env` are configured locally and confirmed excluded by `.gitignore:9:**/.env`. **Zero secret values were read, printed, or committed.**
> - `backend/.env.example` and `frontend/.env.example` were restored with placeholder values matching every variable read by `backend/src/config/env.js` and `frontend/src/services/api.js`.
> - **Real Cloudinary** upload & cleanup tests **PASSED**.
> - **Real MongoDB Atlas** live connection was **BLOCKED** by TLS alert 80 (IP Access List rejection).
> - **Live Browser QA** against the running full stack is **BLOCKED** until MongoDB Atlas accepts this machine's IP (`server.js` intentionally refuses to start HTTP traffic before `connectDB()` succeeds).

---

## 1. Environment Template Restoration

| File | Status | Variables Restored (Placeholders Only) | Git Ignored `.env` Check |
| :--- | :---: | :--- | :---: |
| `backend/.env.example` | **Restored** | `PORT`, `NODE_ENV`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `COOKIE_DOMAIN`, `BCRYPT_ROUNDS`, `FRONTEND_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | `backend/.env` ignored (`.gitignore:9:**/.env`) |
| `frontend/.env.example` | **Restored** | `VITE_API_BASE_URL` | `frontend/.env` ignored (`.gitignore:9:**/.env`) |

---

## 2. Test Results by Verification Layer

### A. Real Cloudinary Integration Tests (`live_cloudinary_qa.mjs`)

| Test Name | Environment | Mocked or Real? | Expected | Actual | Status |
| :--- | :--- | :---: | :--- | :--- | :---: |
| Cloudinary JPEG Upload | Local Node + `backend/.env` | **Real Cloudinary** | HTTPS `res.cloudinary.com` URL + `publicId` | `https=true, hasPublicId=true` | **PASS** |
| Cloudinary PNG Upload | Local Node + `backend/.env` | **Real Cloudinary** | HTTPS `res.cloudinary.com` URL + `publicId` | `https=true, hasPublicId=true` | **PASS** |
| Cloudinary WebP Upload | Local Node + `backend/.env` | **Real Cloudinary** | HTTPS `res.cloudinary.com` URL + `publicId` | `https=true, hasPublicId=true` | **PASS** |
| Cloudinary Cleanup (JPEG) | Local Node + `backend/.env` | **Real Cloudinary** | `destroy()` returns `{ ok: true }` | `ok=true` | **PASS** |
| Cloudinary Cleanup (PNG) | Local Node + `backend/.env` | **Real Cloudinary** | `destroy()` returns `{ ok: true }` | `ok=true` | **PASS** |
| Cloudinary Cleanup (WebP) | Local Node + `backend/.env` | **Real Cloudinary** | `destroy()` returns `{ ok: true }` | `ok=true` | **PASS** |

*All 3 disposable test images uploaded into `postearn/posts` were immediately deleted via `deleteCloudinaryAsset()`.*

### B. Real MongoDB Atlas Integration Tests (`live_integration_qa.mjs`)

| Test Name | Environment | Mocked or Real? | Expected | Actual | Status |
| :--- | :--- | :---: | :--- | :--- | :---: |
| Atlas Connection (`connectDB()`) | Local Node + `backend/.env` | **Real Atlas** | `readyState === 1` | `MongooseServerSelectionError`: `ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR` (SSL alert 80) across all 3 Atlas shards (`ac-e5kf9en-shard-00-0{0,1,2}.povb00k.mongodb.net:27017`) | **BLOCKED** |
| Collections, Indexes & `explain()` | Atlas | **Real Atlas** | `users` & `posts`, index scans | Blocked by Atlas connection error | **BLOCKED** |
| Live Two-Account E2E Workflow (Auth, Profile, Posts, Feed, Likes, Comments, Follow Transaction, Search, Edit/Delete, Authz, Logout) | Atlas + Express | **Real Atlas** | All steps pass & clean up | Blocked by Atlas connection error | **BLOCKED** |

**Root Cause & Required Owner Action:** MongoDB Atlas `SSL alert number 80` (`tlsv1 alert internal error`) occurs when the connecting machine's public IP address is **not allowlisted** in **Atlas → Security → Network Access → IP Access List** (or a network proxy/firewall interferes with Atlas TLS). Whitelist the current IP (or Render outbound IPs for deployment) and re-run the live integration script.

### C. Live Browser QA

| Test Area | Status | Reason |
| :--- | :---: | :--- |
| Full-stack browser E2E at `360px`, `390px`, `768px`, `1024px`, `1440px` | **BLOCKED** | `backend/src/server.js` fails safely without listening until MongoDB Atlas connects (and Chrome remote debugging `DevToolsActivePort` was unavailable in prior checks). Manual checklist provided in [FINAL_QA_CHECKLIST.md](./FINAL_QA_CHECKLIST.md). |

### D. Automated Unit & Mocked Integration Regression Suites

| Suite | Environment | Mocked or Real? | Expected | Actual | Status |
| :--- | :--- | :---: | :--- | :--- | :---: |
| Backend full suite (`npm test`) | Node `v22.15.1` (`node:test`) | Isolated in-memory stubs + real Express/JWT/CSRF/Origin/validators | `110 / 110` pass | **110 / 110 passed** (`14` suites, `0` failed) | **PASS** |
| Frontend full suite (`npm test`) | Vitest + jsdom + Testing Library | Mocked Axios + real React/Router/AuthContext | `61 / 61` pass | **61 / 61 passed** (`10` files, `0` failed, `34.63s`) | **PASS** |
| Frontend production build (`npm run build`) | Vite `6.4.6` | Real production bundle | Clean build | **Passed** (`148` modules, `5.50s`, JS `418.53 kB`, CSS `58.03 kB`) | **PASS** |

---

## 3. Verified vs Remaining Limitations

- **Verified live against real cloud service:** Cloudinary JPEG/PNG/WebP uploads (`res.cloudinary.com` HTTPS URLs, `postearn/posts` folder, optimization transforms) and real Cloudinary `destroy()` asset cleanup.
- **Verified in isolated HTTP/UI tests (real Express middleware, mocked DB):** All auth, cookie flags (`HttpOnly`, `SameSite=Lax`, prod `Secure`), CSRF/Origin rejections, rate limits, profile allowlists, post creation/image magic bytes/5 MB cap, feed sort/filter/pagination, likes/unlikes, comments (author-only delete), follow transactions + standalone compensating fallback, search regex escaping, post edit/delete/share, and UI state guards.
- **Still pending before production sign-off:**
  1. Allowlist current IP in MongoDB Atlas Network Access and execute live Atlas integration tests (collections, indexes, `explain()`, real transactions, full two-account E2E).
  2. Run the manual interactive browser QA checklist in [FINAL_QA_CHECKLIST.md](./FINAL_QA_CHECKLIST.md) across `360px`, `390px`, `768px`, `1024px`, and `1440px`.
