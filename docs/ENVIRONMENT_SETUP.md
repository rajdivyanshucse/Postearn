# Postearn — Environment Setup Guide

> Follow these steps to install and run the Phase 3 foundation locally.

---

## 1. Prerequisites

- **Node.js:** `>= 20.x` (verified with `v22.15.1`)
- **npm:** `>= 10.x` (verified with `10.9.2`)
- **Git**
- Accounts needed in later phases (not required for Phase 3 startup): MongoDB Atlas, Cloudinary, Vercel, Render.

---

## 2. Install Dependencies

Frontend and backend are **independent** packages. Install from each folder:

```bash
# Backend
cd backend
npm install

# Frontend (new terminal or cd ../frontend)
cd ../frontend
npm install
```

---

## 3. Configure Environment Variables

Copy the `.env.example` templates into local `.env` files (**never commit `.env`**):

### Backend (`backend/.env`)
```bash
cd backend
cp .env.example .env
```

On Windows PowerShell:
```powershell
Copy-Item .env.example .env
```

| Variable | Purpose | Default / Phase |
| :--- | :--- | :--- |
| `PORT` | Express server listen port | `5000` (Phase 3) |
| `NODE_ENV` | Runtime mode (`development` / `production`) | `development` (Phase 3) |
| `MONGODB_URI` | MongoDB Atlas connection string | Placeholder for Phase 4 |
| `JWT_SECRET` | Secret for signing/verifying JWT cookies (`>= 32` random bytes required in prod) | Required for Phase 5+ |
| `JWT_EXPIRES_IN` | JWT lifetime string (aligned with cookie `maxAge`) | `7d` (optional) |
| `BCRYPT_ROUNDS` | `bcrypt` cost factor (clamped `>= 10`) | `12` (optional) |
| `COOKIE_DOMAIN` | Optional cookie domain; leave blank for same-origin Vercel `/api` proxy | Empty (optional) |
| `FRONTEND_URL` | Explicit allowed CORS origin(s), comma-separated; **never `*`** | `http://localhost:5173` (Phase 3) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name | Placeholder for media phase |
| `CLOUDINARY_API_KEY` | Cloudinary API key | Placeholder for media phase |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | Placeholder for media phase |

### Frontend (`frontend/.env`)
```bash
cd frontend
cp .env.example .env
```

| Variable | Purpose | Default |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Base URL for Axios requests (`withCredentials: true`) | `/api` (uses Vite dev proxy locally & Vercel rewrite in prod) |

---

## 4. Running Locally

### Start Backend (Terminal 1)
```bash
cd backend
npm run dev      # Uses Nodemon for auto-reload on file changes
# or: npm start  # Production-style start with node src/server.js
```
Verify health check:
```bash
curl http://localhost:5000/api/health
```

### Start Frontend (Terminal 2)
```bash
cd frontend
npm run dev      # Starts Vite dev server at http://localhost:5173
```

### Frontend Production Build & Preview
```bash
cd frontend
npm run build    # Outputs production bundle to frontend/dist/
npm run preview  # Serves the built bundle locally
```

---

## 5. Git Hygiene

- `.gitignore` excludes `node_modules/`, `.env`, `.env.*` (except `.env.example`), `dist/`, `build/`, logs, and OS/editor files.
- `.env.example` files are explicitly tracked via `!.env.example`.
- Never place real API keys, database URIs, or JWT secrets inside source code, docs, or `.env.example`.
