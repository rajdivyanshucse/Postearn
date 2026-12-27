# Postearn

Postearn is a full-stack social posting web application inspired by the Social Page of TaskPlanet, built as a Full Stack Internship assignment.

- **Public GitHub Repository:** https://github.com/rajdivyanshucse/Postearn
- **Database:** MongoDB Atlas (cluster `atlas-oqsvnd-shard-0`, strictly **2** collections: `users` and `posts`; *no credentials published*)
- **Live Frontend URL (Vercel):** *Pending owner dashboard deployment — see [Deployment Report](docs/DEPLOYMENT_REPORT.md)*
- **Live Backend URL / Health Check (Render):** *Pending owner dashboard deployment — health endpoint: `GET /api/health`*

---

## Features

- **Authentication & Sessions:** Register, login (email or username), session persistence (`/api/auth/me`), logout, `HttpOnly` JWT cookies (`HS256`, issuer/audience pinned), double-submit CSRF token + Origin validation, `bcrypt` hashing, rate limiting.
- **User Profiles:** Public profile view (`/profile/:username`), own profile edit (`/profile/edit` with strict allowlist for `name`, `username`, `bio`).
- **Posts & Media:** Text-only, image-only, and text + image posts via backend **Cloudinary** uploads (JPEG/PNG/WebP, `5 MB` cap, magic-byte validation, compensating cleanup on DB save failure).
- **Public Social Feed:** Cursor-paginated authenticated feed (`GET /api/posts`) with server-side filtering (`All`, `Text`, `Image`) and sorting (`Newest`, `Oldest`, `Most liked`).
- **Interactions:** Idempotent atomic likes/unlikes (`$addToSet`/`$pull`) with optimistic UI + rollback, embedded comments (author-only deletion via `$elemMatch`+`$pull`, bounded `$slice` pagination).
- **Social Graph:** Bidirectional follow/unfollow using MongoDB multi-document ACID transactions (exact compensating rollback fallback on standalone MongoDB) plus accessible Followers/Following modals.
- **Search & Discovery:** Dedicated `/search` page (`People` & `Posts` tabs) with literal regex escaping, URL-synced query state, stale-response guard, and reused `PostCard` / follow controls.
- **Post Management & Sharing:** Owner-only inline edit, DB-first delete with best-effort Cloudinary cleanup, shareable `/posts/:postId` detail route, Web Share API + copy-link fallback.
- **Responsive & Accessible UI:** Desktop-first CSS Modules (`tokens.css` + `global.css`), mobile `44px` hit areas, `16px` mobile inputs/selects, `prefers-reduced-motion`, keyboard-accessible menus/dialogs.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, JavaScript (ES6+) / JSX, React Router 7, Axios, CSS Modules + Global CSS Custom Properties
- **Backend:** Node.js (`>= 20.19.0`), Express 5, Mongoose 9, JWT (`jsonwebtoken`), `bcrypt`, `multer`, Cloudinary, `cookie-parser`, `cors`, `helmet`, `express-rate-limit`, `dotenv`
- **Database & Media:** MongoDB Atlas (strictly `users` and `posts`), Cloudinary
- **Deployment Target:** Vercel (frontend + same-origin `/api` rewrite), Render (backend)

> **Strict Restrictions Honored:** No TypeScript, no Tailwind CSS, no Redux, no Next.js, no extra UI frameworks, and **strictly two** MongoDB collections (`users`, `posts`).

---

## Project Structure

```text
Postearn/
├── frontend/
│   ├── src/
│   │   ├── components/   # auth, common, posts, profile, search
│   │   ├── context/      # AuthContext
│   │   ├── layouts/      # AuthLayout
│   │   ├── pages/        # Login, Signup, FeedPage, Profile, EditProfile, SearchPage, PostDetailPage
│   │   ├── services/     # api.js, authService, profileService, postService, followService, searchService
│   │   ├── styles/       # tokens.css, global.css
│   │   ├── tests/        # 10 Vitest files (61 tests)
│   │   └── utils/        # validators & helpers
│   ├── vercel.json       # SPA fallback (add /api rewrite after Render deploy)
│   ├── vite.config.js    # Dev proxy /api -> http://localhost:5000
│   └── .env.example
│
├── backend/
│   ├── src/
│   │   ├── config/       # env.js, db.js, cloudinary.js
│   │   ├── controllers/  # auth, profile, post, follow, search
│   │   ├── middleware/   # auth, csrf, rateLimit, upload, errorHandler
│   │   ├── models/       # User.js, Post.js (strictly 2 collections)
│   │   ├── routes/       # health, auth, profile, user, post, search
│   │   ├── services/     # auth, profile, post, follow, search, cloudinary
│   │   └── utils/        # token, cookie, appError, validators, imageValidation
│   ├── tests/            # 14 node:test suites (110 tests)
│   └── .env.example
│
└── docs/                 # Full architecture, API, testing, audit & deployment docs
```

---

## Local Development Setup

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env    # PowerShell: Copy-Item .env.example .env
# Fill in MONGODB_URI, JWT_SECRET (32+ chars), FRONTEND_URL, CLOUDINARY_*
npm run dev             # http://localhost:5000 (health: GET /api/health)
```

### 2. Frontend
```bash
cd frontend
npm install
cp .env.example .env    # PowerShell: Copy-Item .env.example .env
# Keep VITE_API_BASE_URL=/api to use the Vite dev proxy
npm run dev             # http://localhost:5173
```

### Tests & Production Build
```bash
# Backend (110 tests)
cd backend && npm test

# Frontend (61 tests + production build)
cd frontend && npm test && npm run build
```

---

## API Overview

| Group | Endpoints |
| :--- | :--- |
| Health | `GET /api/health` |
| Auth | `GET /api/auth/csrf-token`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` |
| Profiles | `GET /api/profiles/me`, `PATCH /api/profiles/me`, `GET /api/profiles/:username` |
| Posts | `GET /api/posts?limit&cursor&sort&type`, `POST /api/posts`, `GET /api/posts/:postId`, `PATCH /api/posts/:postId`, `DELETE /api/posts/:postId` |
| Likes | `POST /api/posts/:postId/like`, `DELETE /api/posts/:postId/like` |
| Comments | `GET /api/posts/:postId/comments`, `POST /api/posts/:postId/comments`, `DELETE /api/posts/:postId/comments/:commentId` |
| Follow | `POST /api/users/:userId/follow`, `DELETE /api/users/:userId/follow`, `GET /api/users/:userId/followers`, `GET /api/users/:userId/following` |
| Search | `GET /api/search/users?q&page&limit`, `GET /api/search/posts?q&page&limit` |

---

## Deployment Overview (Render + Vercel)

See full step-by-step instructions and live verification results in [docs/DEPLOYMENT_REPORT.md](docs/DEPLOYMENT_REPORT.md) and [docs/DEPLOYMENT_ARCHITECTURE.md](docs/DEPLOYMENT_ARCHITECTURE.md).

1. **Render (Backend):** Root directory `backend`, build `npm install`, start `npm start`, health check `/api/health`, set `NODE_ENV=production`, `MONGODB_URI`, strong `JWT_SECRET`, `FRONTEND_URL=https://<your-vercel-domain>`, and `CLOUDINARY_*`. Leave `COOKIE_DOMAIN` empty so cookies bind to the Vercel frontend origin through the rewrite.
2. **Vercel (Frontend):** Root directory `frontend`, build `npm run build`, output `dist`, env `VITE_API_BASE_URL=/api`. After Render gives you the backend URL, add the `/api/:path*` rewrite above the SPA fallback in `frontend/vercel.json` and redeploy.

---

## Documentation Index

- [Project Requirements](docs/PROJECT_REQUIREMENTS.md) | [Acceptance Criteria](docs/ACCEPTANCE_CRITERIA.md) | [Phase Tracker](docs/PHASE_TRACKER.md)
- [Project Architecture](docs/PROJECT_ARCHITECTURE.md) | [Authentication Architecture](docs/AUTHENTICATION_ARCHITECTURE.md) | [Deployment Architecture](docs/DEPLOYMENT_ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md) | [Database Indexes](docs/DATABASE_INDEXES.md) | [API Requirements](docs/API_REQUIREMENTS.md)
- [Security Audit](docs/SECURITY_AUDIT.md) | [Performance Audit](docs/PERFORMANCE_AUDIT.md)
- [Responsive UI Audit](docs/RESPONSIVE_UI_AUDIT.md) | [UI Accessibility Audit](docs/UI_ACCESSIBILITY_AUDIT.md)
- [Integration Test Report](docs/INTEGRATION_TEST_REPORT.md) | [Final QA Checklist](docs/FINAL_QA_CHECKLIST.md) | [Deployment Report](docs/DEPLOYMENT_REPORT.md)
