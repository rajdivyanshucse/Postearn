# Postearn — Design Decisions Log

> **Document Status:** Provisional Draft (Phase 2 — UI/UX Architecture & Design System)  
> Documents *why* key UI/UX and CSS architecture decisions were made, plus assumptions pending TaskPlanet PDF verification.

---

## 1. Confirmed Design Decisions

| ID | Decision | Rationale |
| :--- | :--- | :--- |
| **DD-01** | **CSS Modules + Global CSS Custom Properties** (no Tailwind CSS, no MUI) | Confirmed by project owner in Phase 2. Keeps bundle lightweight, avoids unused UI library overhead, enforces scoped component styles, and showcases clean CSS fundamentals for the internship evaluation. |
| **DD-02** | **Single Token Source (`tokens.css`)** | All colors, typography, spacing (`4px` grid), radii, shadows, z-index layers, and transition timings live in `:root` variables so theming/PDF alignment tweaks happen in one file rather than dozens of stylesheets. |
| **DD-03** | **Desktop-First CSS with Dedicated Mobile Composition** | Matches project requirement and evaluator desktop viewing while replacing (not shrinking) desktop sidebars with a mobile bottom navigation bar and stacked mobile layouts below `768px`. |
| **DD-04** | **Calm Light Canvas (`#F4F6F9`) + Crisp White Cards (`#FFFFFF`)** | Provides clear visual hierarchy and figure-ground separation using hairline `#E2E8F0` borders and minimal shadows instead of noisy gradients or heavy elevation. |
| **DD-05** | **Primary Blue (`#2563EB`) + Distinct Rose Like (`#E11D48`)** | Separates primary navigation/CTAs from emotional social engagement (heart like state), improving scannability across busy feeds and achieving strong WCAG AA contrast. |
| **DD-06** | **Inter + Native System UI Fallback Stack** | Clean, legible geometric sans-serif widely trusted in modern web apps; native fallback guarantees crisp rendering even if external font loading is slow or blocked. |
| **DD-07** | **3-Column Shell on Feed Only; Focused Columns Elsewhere** | Maximizes social discovery on the Feed without cluttering composer forms (`Create/Edit Post`), reading threads (`Post Comments`), or settings (`Edit Profile`). |
| **DD-08** | **Load More Pagination (Not Auto Infinite Scroll)** | Gives predictable footer access, prevents jarring layout jumps, keeps pagination testing deterministic for internship reviewers, and avoids runaway requests on Render cold starts. |
| **DD-09** | **Optimistic UI for Likes & Comments + In-Flight Locks** | Satisfies immediate-feedback engineering requirement while protecting against duplicate likes/comments via atomic backend ops, button locking, and automatic rollback on failure. |
| **DD-10** | **No TaskPlanet Branding or Earning Chrome** | Preserves original Postearn identity and avoids out-of-scope task/wallet/reward UI while remaining inspired by clean social-feed interaction patterns. |
| **DD-11** | **Mandatory Accessibility Baseline** | Visible `:focus-visible` outlines, semantic landmarks, `aria-pressed` on like toggles, `aria-current="page"` on active nav, `>= 44px` mobile touch targets, `16px` mobile input font, and `prefers-reduced-motion` support. |

---

## 2. Provisional Assumptions Pending TaskPlanet PDF Reference

> ⚠️ **`reference/taskplanet-social-reference.pdf` was NOT present** in `C:\projects\Postearn\Postearn` or `C:\projects\Postearn` during Phase 2. No screenshot details were fabricated.

Once the PDF is added and inspected, validate these specific provisional choices:

| ID | Provisional Choice | What to Validate Against the 18 Screenshots |
| :--- | :--- | :--- |
| **PA-01** | Primary brand hue (`#2563EB`) & neutral light canvas (`#F4F6F9`) | Whether TaskPlanet uses a warmer/cooler accent color or dark-tinted canvas that should inspire Postearn's tone (without copying branding). |
| **PA-02** | Three-column Feed layout (Left Nav + Feed + Right Suggestions) | Whether TaskPlanet uses a centered two-column feed, full-width header tabs, or a persistent right panel. |
| **PA-03** | Feed Tabs (`All Posts` | `Following`) | Exact tab organization/presence on the Social Page feed (excluding any non-Postearn task/earning tabs). |
| **PA-04** | Quick Composer Prompt (`"What's on your mind?"`) at top of Feed | Whether creation is inline-expandable on the feed or strictly via a dedicated `/posts/new` route / modal. |
| **PA-05** | Post Card engagement bar (`Like`, `Comment`, optional `Copy Link`) | Exact placement, icon style, count formatting, and whether any preview comments appear directly inside feed cards. |
| **PA-06** | Dedicated `/posts/:postId` Post Comments page | Whether comments open inline below cards, inside a modal/drawer, or on a dedicated detail route. |
| **PA-07** | Profile Header layout (Avatar + bio + inline counts + Posts tab) | Whether TaskPlanet uses a cover banner image on profiles (note: cover banners are currently **out of scope** and not in the `users` schema). |
| **PA-08** | Discovery 3-col grid (desktop) → 2-col (tablet) → list (mobile) | Exact visual card density and follow-button placement. |

---

## 3. Design Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Rework after TaskPlanet PDF arrives** | Moderate | CSS variables in `tokens.css` centralize colors, spacing, radii, and typography so visual adjustments won't require rewriting components. |
| **Tall / portrait / panoramic user images breaking feed rhythm** | Moderate | Cap feed card image height (`max-height: 520px` desktop / `380px` mobile) with `object-fit: cover`, while Detail Lightbox shows full uncropped `object-fit: contain`. |
| **Long usernames, words, or URLs causing overflow on `360px` mobile** | High | Enforce `min-width: 0` on flex/grid containers, `overflow-wrap: anywhere` on text bodies, and single-line `text-overflow: ellipsis` on user row headers. |
| **Optimistic UI flicker or stuck states on Render cold start** | Moderate | Roll back gracefully on error, show toast feedback, use accurate skeleton loaders, and keep in-flight locks scoped cleanly per post/form. |
| **DD-12** | **Approved Phase 3 Decisions Locked** | (1) Post requires text, image, or both; (2) Comment deletion allowed by comment author OR post owner; (3) Feed requires auth (guests redirect to `/login`); (4) JWT stored strictly in **HttpOnly cookies** (never `localStorage`/`sessionStorage`) with same-origin `/api` proxy planned for Vercel → Render; (5) JS/JSX only; (6) CSS Modules + global CSS custom properties; (7) Strictly 2 collections (`users`, `posts`). |
| **Unresolved** | *No remaining Phase 1 functional blockers* | Only TaskPlanet PDF visual reconciliation (`PA-01`–`PA-08`) remains pending if/when the reference PDF is supplied. |
