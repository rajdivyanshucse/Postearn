# Postearn — Deployment Architecture

> **Status:** Deployment blueprint (Phase 3). Actual production deployment is executed and verified in **Phase 19**.

---

## 1. Hosting Topology

| Component | Platform | Role |
| :--- | :--- | :--- |
| Frontend | **Vercel** | Serves Vite production build (`frontend/dist`) & proxies `/api/*` to Render |
| Backend | **Render** | Runs Express server (`backend/src/server.js`) |
| Database | **MongoDB Atlas** | Managed replica set hosting strictly `users` and `posts` |
| Media | **Cloudinary** | Image storage & CDN (`secure_url` + `public_id` stored in MongoDB) |

---

## 2. Same-Origin `/api` Proxy Architecture (Why & How)

Direct cross-site cookie auth between `https://postearn.vercel.app` and `https://postearn-api.onrender.com` is fragile because Safari ITP, Firefox ETP, and Chrome third-party cookie restrictions can block or drop `SameSite=None` cookies.

**Solution:** Use a **same-origin proxy / rewrite**:

```text
Browser
  │  GET/POST https://your-app.vercel.app/api/...
  │  (First-party HttpOnly cookie attached automatically!)
  ▼
Vercel Edge Rewrite (vercel.json — added in Phase 19)
  │  Rewrites /api/:path*  →  https://your-api.onrender.com/api/:path*
  ▼
Render Express Backend (trust proxy = 1)
  │  Reads cookie, validates Origin/headers, responds with Set-Cookie
  ▼
Vercel forwards response & Set-Cookie back to Browser as first-party origin
```

### Planned `frontend/vercel.json` Rewrite (Created in Phase 19)
```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://<RENDER_SERVICE_DOMAIN>/api/:path*"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```
- The first rule proxies all `/api/*` requests to Render under the **same frontend origin**.
- The second rule handles client-side React Router SPA deep links (`/feed`, `/profile/:username`, etc.) so hard refreshes don't return Vercel 404s.
- Local development mirrors this exact pattern using **Vite's `server.proxy`** in `frontend/vite.config.js` (`/api` → `http://localhost:5000`).

### Cookie & Credential Behavior Through the Proxy
1. Browser sends requests to `VITE_API_BASE_URL=/api` with `withCredentials: true`.
2. Express sets `Set-Cookie: postearn_token=...; HttpOnly; Secure; SameSite=Lax; Path=/` (do **not** set a `Domain=` attribute pointing at `onrender.com` — omit `Domain` so the cookie binds automatically to the frontend host!).
3. Because the request stays same-origin to the browser, cookies persist reliably across refreshes and tabs even with third-party cookies disabled.
4. `app.set('trust proxy', 1)` in production ensures `express-rate-limit` and protocol checks respect forwarded proxy headers (`X-Forwarded-For`, `X-Forwarded-Proto`).

### Caveats to Verify During Phase 19
- **Large multipart uploads:** Confirm Vercel rewrite body-size limits support our planned `5 MB` image uploads (Vercel serverless/edge limits vary; if a proxy limit blocks >4.5 MB, either lower max upload size to `4 MB` or test direct signed upload / Render fallback).
- **Header forwarding:** Verify `Origin` and `Set-Cookie` pass through unchanged during smoke testing in Chrome and Safari.
- **Cold starts:** Render free tier sleeps after inactivity; frontend should display skeletons/loading feedback and retry states on initial wake-up.

---

## 3. Production Environment Variables

### Render (`backend`)
- `PORT` (provided by Render automatically)
- `NODE_ENV=production`
- `MONGODB_URI` (Atlas connection string with dedicated least-privilege DB user)
- `JWT_SECRET` (strong random secret, never reused from dev)
- `FRONTEND_URL` (`https://<your-vercel-domain>`)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`

### Vercel (`frontend`)
- `VITE_API_BASE_URL=/api`

---

## 4. Phase 19 Smoke Test Checklist
1. `GET https://<vercel-domain>/api/health` returns `200 OK`.
2. Register / Login sets first-party `HttpOnly; Secure; SameSite=Lax` cookie visible in DevTools (not in `document.cookie`, `localStorage`, or `sessionStorage`).
3. Refreshing `/feed` preserves session.
4. Upload image post succeeds through proxy and persists Cloudinary URL in Atlas.
5. Logout clears cookie and redirects to `/login`.
6. Hard refresh on `/profile/:username` serves React app (no Vercel 404).
7. Verify MongoDB Atlas contains strictly 2 collections (`users`, `posts`).
