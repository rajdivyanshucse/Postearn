# Postearn — Database Setup, Lifecycle & Security Remediation

---

## 1. Connection Lifecycle (`backend/src/config/db.js`)

- Uses **Mongoose `9.13.6`** (`mongodb` driver `7.9.1`).
- Reads `MONGODB_URI` via `backend/src/config/env.js`. **Never hardcodes credentials** and **never logs the URI** or credentials in error/status logs.
- **Reuses connections:** Returns immediately if `readyState === 1`; shares an in-flight `connectionPromise` if concurrent callers invoke `connectDB()`.
- **Fail-safe startup (`backend/src/server.js`):**
  - Calls `await connectDB()` **before** `app.listen(...)`.
  - Server refuses to accept HTTP requests if `MONGODB_URI` is missing or Atlas is unreachable (exits with code `1`).
- **Event monitoring:** Logs `connected`, `disconnected`, and sanitized `error.message` once (guarded by `listenersRegistered`).
- **Graceful shutdown:** `SIGINT` and `SIGTERM` close the HTTP server and run `await disconnectDB()`.
- **Health endpoint (`GET /api/health`):** Reports `database: "connected"` (`200 OK`) when healthy or `database: "disconnected"` / `"degraded"` (`503 Service Unavailable`) if the connection drops.

---

## 2. Required Environment Variable

In `backend/.env` (copied from `backend/.env.example`, **never committed**):

```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/postearn?retryWrites=true&w=majority
```

### Connecting MongoDB Atlas
1. Create a cluster in MongoDB Atlas (M0 free tier supports replica-set transactions).
2. Create a database user with read/write permissions scoped to the `postearn` database (least privilege).
3. Configure Network Access to allow your local dev IP (and Render outbound IPs / temporary allowlist for deployment).
4. Copy the Node.js driver connection string into `backend/.env` as `MONGODB_URI`.
5. Run `npm run dev` in `backend/` and verify logs show:
   - `MongoDB connected successfully.`
   - `Postearn API running on http://localhost:5000 (development)`
6. Hit `GET http://localhost:5000/api/health` → expect `200 OK` with `"database": "connected"`.
7. Verify in Atlas Data Explorer that **only two collections** exist (`users` and `posts`).

---

## 3. Running Database Validation Tests

```bash
cd backend
npm test
```

Runs `node --test tests/*.test.js` using Node's built-in test runner (no extra test packages, no real Atlas credentials required).

**Coverage:**
- Strictly 2 registered Mongoose models (`User`, `Post`) mapped to `users` and `posts`.
- `timestamps: true` on both models.
- Valid `User` normalization (trimmed & lowercased `email`/`username`), missing fields, invalid email, bad/reserved username, `password` excluded from default selection & JSON, self-reference rejection on `followers`/`following`, non-HTTPS image URL rejection, unique indexes & `createdAt` index.
- Valid text-only, image-only, and text-and-image `Post` documents; empty-post rejection; `> 1000` char rejection; embedded comment `_id`/ref/timestamps; invalid comment rejections; `ObjectId` refs; `{ createdAt: -1 }` and `{ author: 1, createdAt: -1 }` indexes.
- `connectDB('')` fail-safe guard rejecting with `MONGODB_URI_MISSING`.

> **Environment Note (Phase 4):** `backend/.env` and local `mongod` were **not** present in this workspace during Phase 4, so unit/schema validation tests passed completely while live Atlas connection & physical index creation tests remain pending until a real `MONGODB_URI` is provided.

---

## 4. Backend Dependency Vulnerability Remediation

### Before Phase 4 (`npm audit`)
- **Total:** `7` vulnerabilities (`2` moderate, `2` high, `3` critical)
  - `mongoose@8.24.15` → `mongodb < 7.9.0` (3 **critical** advisories: SRV validation redirect, timeout reply exposure, OIDC `ALLOWED_HOSTS` bypass).
  - `bcrypt@5.1.1` → `@mapbox/node-pre-gyp` → `tar <= 8.0.1` (**high** / **critical** advisories).
  - `nodemon@3.1.14` → `minimatch 7.0.0–11.0.7` (2 **moderate** dev-only advisories).

### Upgrades Applied (Without `npm audit fix --force`)
- Upgraded `mongoose` from `^8.13.2` (`8.24.15`) → **`^9.13.6`** (`mongodb` resolved to **`7.9.1`**).
- Upgraded `bcrypt` from `^5.1.1` → **`^6.0.0`** (removed `@mapbox/node-pre-gyp` and `tar`; uses `node-addon-api` + `node-gyp-build`).
- Updated `backend/package.json` `engines.node` to `>=20.19.0` to match Mongoose 9 requirements (workspace uses Node `v22.15.1`).
- Removed **49** deprecated transitive packages.

### After Phase 4
- **`npm audit --omit=dev` (production dependencies):** **`0 vulnerabilities`**.
- **`npm audit` (including dev dependencies):** **`2 moderate` remaining** (`nodemon@3.1.14` → `minimatch 7.0.0–11.0.7`, dev-only file watcher; `nodemon` is already on latest `3.1.14`). Not force-downgraded to avoid breaking dev tooling.
