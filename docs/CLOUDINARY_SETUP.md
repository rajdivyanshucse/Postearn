# Postearn — Cloudinary Setup Guide

> **Security Rule:** Cloudinary credentials belong **strictly on the backend**. Never put `CLOUDINARY_API_SECRET` in `frontend/` code, never use unsigned direct browser uploads, and never commit `.env` files.

---

## 1. Required Backend Environment Variables

Already defined with placeholder values in `backend/.env.example`:

```env
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

*(Note: Frontend requires **zero** Cloudinary environment variables.)*

---

## 2. Create & Configure a Cloudinary Account

1. Sign up for a free account at [https://cloudinary.com](https://cloudinary.com).
2. Open the **Dashboard** (or **Programmable Media → API Keys**).
3. Copy these three values:
   - **Cloud name** → `CLOUDINARY_CLOUD_NAME`
   - **API Key** → `CLOUDINARY_API_KEY`
   - **API Secret** → `CLOUDINARY_API_SECRET`

---

## 3. Local Development Setup

1. Copy `backend/.env.example` to `backend/.env` if not already created:
   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```
2. Paste your three Cloudinary values into `backend/.env` (never commit this file — it is ignored by `.gitignore`).
3. Start the backend (`cd backend && npm run dev`) and verify image uploads succeed through `POST /api/posts`.
4. Confirm uploaded assets appear under **Media Library → `postearn/posts`**.

---

## 4. Production Setup on Render

1. Open your Render Web Service for `backend`.
2. Go to **Environment → Environment Variables**.
3. Add:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
4. Redeploy or trigger a service restart.
5. **Phase 19 Proxy Check:** When deploying behind Vercel `/api` rewrites, verify that `5 MB` multipart uploads pass through Vercel's request body limit cleanly (if Vercel caps serverless/edge proxy payloads at `4.5 MB`, either cap uploads at `4 MB` or review direct proxy routing during Phase 19).

---

## 5. Failure Behavior When Unconfigured

If any of the three variables are missing, the backend boots normally (so auth and text-only posts remain unaffected) and image upload attempts fail safely with:

```json
{
  "success": false,
  "error": {
    "code": "CLOUDINARY_NOT_CONFIGURED",
    "message": "Image upload service is not configured on the server."
  }
}
```
*(HTTP `503 Service Unavailable` — no post is created and no secret values are logged.)*
