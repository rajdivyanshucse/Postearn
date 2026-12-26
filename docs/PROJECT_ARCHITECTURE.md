# Postearn — Project Architecture

> **Phase 3 Baseline:** Foundation & environment architecture only. No feature routes, auth endpoints, or MongoDB models are implemented yet.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    Browser["User Browser"] -->|"HTTPS (same-origin)"| Vercel["Vercel Frontend (React + Vite JSX)"]
    Vercel -->|"/api/* rewrite proxy"| Render["Render Backend (Node + Express)"]
    Render -->|"Mongoose ODM (2 collections: users, posts)"| Atlas["MongoDB Atlas"]
    Render -->|"Signed SDK upload / destroy"| Cloudinary["Cloudinary Media Storage"]
```

- **Frontend** (`frontend/`) and **Backend** (`backend/`) are independently installable and deployable JavaScript (ES6+) packages (`"type": "module"`).
- **Database** consists strictly of **two** MongoDB collections: `users` and `posts`.
- **Authentication** uses signed JWTs stored exclusively in **HttpOnly cookies** (never `localStorage` or `sessionStorage`).

---

## 2. Repository Layout & Folder Responsibilities

```text
Postearn/
├── frontend/
│   ├── public/              # Static assets served as-is
│   ├── src/
│   │   ├── assets/          # Bundled images, icons, SVGs
│   │   ├── components/      # Reusable UI components (built in Phase 11+)
│   │   ├── pages/           # Route-level screens (built in Phase 12+)
│   │   ├── layouts/         # Shared AppShell / AuthLayout wrappers
│   │   ├── hooks/           # Custom React hooks
│   │   ├── context/         # React Context (e.g., AuthContext, ToastContext)
│   │   ├── services/        # Axios instance (api.js) & API call modules
│   │   ├── utils/           # Pure formatting/validation helpers
│   │   ├── styles/          # Global CSS custom properties (tokens.css) & base styles
│   │   ├── App.jsx          # Router & root composition
│   │   └── main.jsx         # Vite React entry point
│   ├── .env.example         # Frontend env var template (tracked)
│   ├── index.html           # Vite HTML entry
│   ├── package.json         # Independent frontend dependencies & scripts
│   └── vite.config.js       # Vite React plugin, /api dev proxy, CSS Modules config
│
├── backend/
│   ├── src/
│   │   ├── config/          # env.js, cloudinary.js (+ db.js added in Phase 4)
│   │   ├── controllers/     # Express route handlers (added Phase 6+)
│   │   ├── middleware/      # errorHandler.js (+ auth, validation, upload later)
│   │   ├── models/          # Strictly User & Post Mongoose models (added Phase 4)
│   │   ├── routes/          # Express route definitions (healthRoutes.js now)
│   │   ├── services/        # External/domain service wrappers
│   │   ├── utils/           # Pure backend helper utilities
│   │   ├── app.js           # Express middleware & route wiring
│   │   └── server.js        # HTTP server bootstrap & graceful shutdown
│   ├── .env.example         # Backend env var template (tracked)
│   └── package.json         # Independent backend dependencies & scripts
│
├── docs/                    # Project, UI/UX, architecture & phase tracking docs
├── .gitignore               # Ignores node_modules, .env, dist, logs, OS/IDE files
└── README.md                # Project entry guide
```

---

## 3. Approved Technology Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React.js, Vite, JavaScript/JSX, React Router, Axios, CSS Modules + global CSS custom properties |
| Backend | Node.js, Express.js, Mongoose, JWT, `bcrypt`, `cookie-parser`, `cors`, `helmet`, `express-rate-limit`, `dotenv`, Cloudinary SDK |
| Database | MongoDB Atlas (strictly 2 collections: `users`, `posts`) |
| Tooling | Nodemon (backend dev) |
| Hosting | Vercel (frontend), Render (backend), MongoDB Atlas (DB), Cloudinary (images) |

**Prohibited:** TypeScript, Tailwind CSS, FastAPI, Next.js, Redux, unnecessary UI libraries, and any third MongoDB collection.

---

## 4. Resolved Core Engineering Rules

1. A post must contain **text, an image, or both** — neither may be empty simultaneously.
2. A comment may be deleted by **its author OR the owner of the parent post**.
3. The feed is accessible **only to authenticated users**; unauthenticated visitors redirect to `/login`.
4. Authentication uses **JWT stored in HttpOnly cookies** (never `localStorage` or `sessionStorage`).
5. Frontend uses **JavaScript and JSX only** (no TypeScript).
6. Styling uses **CSS Modules + global CSS custom properties** (no Tailwind).
7. The database contains **strictly two collections**: `users` and `posts`.
