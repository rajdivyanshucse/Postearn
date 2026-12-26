# Postearn — UI & Accessibility Audit (Phase 17)

> **Scope:** Static semantic, keyboard, ARIA, focus, contrast, motion, and touch-target review of all existing pages and shared components. **Interactive screen-reader and live browser contrast checks were NOT executed** because Chrome remote debugging (`DevToolsActivePort`) is unavailable in this workspace.

---

## 1. Accessibility Checklist

| Category | Status | Evidence / Notes |
| :--- | :---: | :--- |
| **Semantic HTML** | Verified | Proper `<header>`, `<nav aria-label="...">`, `<main>`, `<section>`, `<article>`, `<time dateTime="...">`, `<ul>`/`<li>`, and single `<h1>` per page. |
| **Accessible Input Labels** | Verified | Every input, textarea, and `<select>` has an explicit associated `<label htmlFor="...">` (or visually hidden `.srOnly` label on `SearchPage` and `PostCard` inline editor). |
| **Visible Keyboard Focus** | Verified | Global `:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }` in `frontend/src/styles/global.css`. |
| **Keyboard Menus & Dialogs** | Verified | `FollowListModal` (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`) closes on `Escape` and backdrop click. `PostCard` owner menu (`aria-haspopup="menu"`, `aria-expanded`, `role="menu"`, `role="menuitem"`) closes on `Escape` and outside click. |
| **Reduced Motion** | Verified | `@media (prefers-reduced-motion: reduce)` globally disables transitions/animations in `global.css`. |
| **Touch Targets (`>= 44px` on mobile)** | Improved | Upgraded mobile nav links, logout button, PostCard menu trigger/items, inline edit/delete buttons, comment controls, modal retry buttons, and PostDetail/Profile/EditProfile back links to `min-height: 44px`. |
| **iOS Mobile Input Zoom Prevention** | Improved | Verified/added `font-size: 16px` on mobile (`<= 767px`) across `AuthForm`, `EditProfile`, `PostComposer`, `CommentsSection`, `PostCard` editor, `SearchPage`, and `FeedToolbar` `<select>`. |
| **Live Status & Error Announcements** | Verified | Errors use `role="alert"`; loading skeletons, search status, share feedback, and composer notices use `role="status"` or `aria-live="polite"`. |
| **Meaningful Button Names** | Improved | Added `aria-label="Postearn home"` on `FeedPage` brand link so compact `<= 420px` header remains clearly labeled for screen readers. Like, Comment, Share, Follow, Delete, and Post actions buttons all carry descriptive labels. |
| **Text Contrast (Design Tokens)** | Verified | Primary `#0f172a` on `#ffffff` (~17:1), Secondary `#475569` on `#ffffff` (~7.5:1), Muted `#64748b` on `#ffffff` (~4.7:1, meets WCAG AA `4.5:1`), Primary button `#ffffff` on `#2563eb` (~5.1:1). |
| **Wrapping & Long Content** | Improved | `overflow-wrap: anywhere` added/verified across post text, comment text, comment author names, profile identity, modal headers, errors, and image preview metadata. |

---

## 2. Unverified Items (Browser / AT Tools Required)

- Live screen-reader walkthrough (NVDA / VoiceOver).
- Computed color-contrast check in Chrome DevTools Accessibility panel.
- Focus trap cycling inside `FollowListModal` on real keyboard Tab traversal.
- Actual mobile virtual-keyboard viewport resize behavior on iOS Safari / Android Chrome.
