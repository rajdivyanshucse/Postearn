# Postearn

Postearn is a full-stack social posting web application inspired by the Social Page of TaskPlanet, built as a Full Stack Internship assignment.

> **Current Status:** Phase 3 (Project Architecture & Environment Setup) complete — pending review. Feature development (models, auth, posts, UI screens) has **not** started yet.

---

## Tech Stack

- **Frontend:** React.js, Vite, JavaScript (ES6+) / JSX, React Router, Axios, CSS Modules + Global CSS Custom Properties
- **Backend:** Node.js, Express.js, Mongoose, JWT (HttpOnly cookies), `bcrypt`, `cookie-parser`, `cors`, `helmet`, `express-rate-limit`, `dotenv`, Cloudinary
- **Database:** MongoDB Atlas (strictly **2** collections: `users` and `posts`)
- **Deployment Target:** Vercel (frontend + `/api` proxy), Render (backend), MongoDB Atlas (database), Cloudinary (image storage)

> **Restrictions:** No TypeScript, no Tailwind CSS, no Redux, no Next.js, no unnecessary UI libraries, and no third MongoDB collection.

---

## Project Structure

```text
Postearn/
├── frontend/     # Independent React + Vite (JSX) app
├── backend/      # Independent Node.js + Express REST API
├── docs/         # Requirements, UI/UX, architecture & phase tracker
├── .gitignore
└── README.md
```

---

## Quick Start

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env    # PowerShell: Copy-Item .env.example .env
npm run dev             # http://localhost:5000 (health: GET /api/health)
```

### 2. Frontend
```bash
cd frontend
npm install
cp .env.example .env    # PowerShell: Copy-Item .env.example .env
npm run dev             # http://localhost:5173
```

### Frontend Production Build
```bash
cd frontend
npm run build
npm run preview
```

---

## Documentation Index

- [Project Requirements](docs/PROJECT_REQUIREMENTS.md)
- [Project Architecture](docs/PROJECT_ARCHITECTURE.md)
- [Environment Setup](docs/ENVIRONMENT_SETUP.md)
- [Authentication Architecture](docs/AUTHENTICATION_ARCHITECTURE.md)
- [Deployment Architecture](docs/DEPLOYMENT_ARCHITECTURE.md)
- [Database Requirements](docs/DATABASE_REQUIREMENTS.md)
- [API Requirements](docs/API_REQUIREMENTS.md)
- [User Flows](docs/USER_FLOWS.md)
- [Screen Inventory](docs/SCREEN_INVENTORY.md)
- [Screen Layouts](docs/SCREEN_LAYOUTS.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Component Specifications](docs/COMPONENT_SPECIFICATIONS.md)
- [Responsive Design](docs/RESPONSIVE_DESIGN.md)
- [Design Decisions](docs/DESIGN_DECISIONS.md)
- [Acceptance Criteria](docs/ACCEPTANCE_CRITERIA.md)
- [Phase Tracker](docs/PHASE_TRACKER.md)
