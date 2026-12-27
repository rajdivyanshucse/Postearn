# Postearn V2 — Phase 21: Multi-Theme System

> **Scope:** Five selectable, accessible, persistent themes (`Light`, `Dark`, `Midnight Blue`, `Emerald`, `Sunset`) applied across every existing Postearn screen and CSS Module without altering backend APIs, database schemas, authentication architecture, or dependencies.

---

## 1. Theme Palettes

All themes are defined under `:root[data-theme='<id>']` in `frontend/src/styles/tokens.css` (with `light` also bound to `:root` as the default fallback).

| Theme ID | Display Name | Mode (`color-scheme`) | Page Background | Card Background | Primary Text | Secondary Text | Muted Text | Primary Accent | Logo Backing |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `light` | **Light** | `light` | `#f4f6f9` | `#ffffff` | `#0f172a` | `#475569` | `#64748b` | `#2563eb` | `transparent` |
| `dark` | **Dark** | `dark` | `#111317` | `#161a20` | `#f1f5f9` | `#cbd5e1` | `#94a3b8` | `#60a5fa` | `#f8fafc` pill |
| `midnight` | **Midnight Blue** | `dark` | `#070d1c` | `#0d172c` | `#eef4ff` | `#b9cae8` | `#849ec9` | `#5aa9ff` | `#f1f5f9` pill |
| `emerald` | **Emerald** | `dark` | `#061410` | `#0a1f18` | `#ecfdf5` | `#b6dfd0` | `#7cb5a0` | `#34d399` | `#f0fdf4` pill |
| `sunset` | **Sunset** | `light` | `#fdf4ee` | `#fffcf9` | `#2d1810` | `#684233` | `#825848` | `#c2410c` | `transparent` |

> **Logo contrast handling:** Because `frontend/public/logo.png` contains dark charcoal lettering for `"Post"`, dark themes (`dark`, `midnight`, `emerald`) apply a subtle light pill backing via `--color-logo-bg` and `--logo-padding` so the brand mark remains crisp in every theme.

---

## 2. Theme Architecture

| File | Responsibility |
| :--- | :--- |
| `frontend/src/utils/themes.js` | Single source of truth for `THEME_STORAGE_KEY` (`postearn_theme`), `DEFAULT_THEME` (`light`), `THEMES` metadata (names, descriptions, swatch colors), validation (`isValidTheme`), safe `localStorage` read/write helpers, and `applyThemeToDocument()`. |
| `frontend/src/context/ThemeContext.jsx` | Centralized React Context provider (`ThemeProvider`) managing active theme state, applying `data-theme` to `<html>`, persisting changes to `localStorage`, and syncing across browser tabs via `storage` events. |
| `frontend/src/hooks/useTheme.js` | Hook wrapper returning the active `ThemeContext` (with a safe read-only `light` fallback if an isolated legacy component/test mounts without `<ThemeProvider>`). |
| `frontend/src/components/common/ThemeSelector.jsx` & `.module.css` | Accessible dropdown listbox displaying all 5 themes with 3-color swatches, theme names, descriptions, and non-color-only active state (`aria-selected="true"` + visible `✓ Active` badge). |
| `frontend/index.html` | Synchronous pre-paint inline script that reads `postearn_theme` (validated against the 5 allowed IDs inside `try/catch`) and sets `data-theme` on `<html>` before React mounts to avoid a flash of the wrong theme. |
| `frontend/src/styles/tokens.css` | Shared spacing/radius/typography tokens plus complete semantic color & shadow palettes for all 5 themes. |
| `frontend/src/styles/global.css` | Applies theme tokens to `html`/`body`, links, focus outlines, and respects `prefers-reduced-motion`. |

---

## 3. Semantic CSS Custom Properties

Each of the five themes defines the full semantic token contract:

- **Backgrounds & Surfaces:** `--color-bg-main`, `--color-bg-surface`, `--color-bg-surface-secondary`, `--color-bg-card`, `--color-bg-modal`, `--color-bg-dropdown`, `--color-bg-input`, `--color-bg-overlay`, `--color-bg-skeleton`
- **Text:** `--color-text-primary`, `--color-text-secondary`, `--color-text-muted`, `--color-text-inverse`
- **Brand, Buttons & Focus:** `--color-primary`, `--color-primary-hover`, `--color-primary-active`, `--color-primary-subtle`, `--color-primary-border`, `--color-focus-ring`, `--color-secondary`, `--color-secondary-hover`, `--color-secondary-subtle`, `--color-secondary-hover-bg`
- **Borders & Inputs:** `--color-border`, `--color-border-strong`, `--color-border-input`, `--color-border-input-hover`
- **Semantic States:** `--color-success`, `--color-success-bg`, `--color-success-border`, `--color-warning`, `--color-warning-bg`, `--color-warning-border`, `--color-error`, `--color-error-hover`, `--color-error-text`, `--color-error-bg`, `--color-error-bg-hover`, `--color-error-border`, `--color-error-border-strong`, `--color-error-ring`
- **Solid Danger Controls (white text >= 4.8:1 across all themes):** `--color-danger-solid-bg`, `--color-danger-solid-hover`, `--color-danger-solid-text`
- **Interactions & Disabled:** `--color-like`, `--color-like-hover`, `--color-like-bg`, `--color-like-bg-hover`, `--color-disabled-bg`, `--color-disabled-text`
- **Media Overlays:** `--color-overlay-control-bg`, `--color-overlay-control-bg-hover`, `--color-overlay-control-text`
- **Logo Backing & Elevation:** `--color-logo-bg`, `--logo-padding`, `--shadow-xs`, `--shadow-sm`, `--shadow-md`, `--shadow-lg`

---

## 4. Persistence Mechanism

- Stored strictly under **`localStorage['postearn_theme']`** — **no JWTs, passwords, CSRF tokens, or sensitive user data** are ever written to `localStorage`.
- Persists across page refreshes, route navigation, browser restarts, and logout/login cycles.
- Invalid values or unavailable/throwing `localStorage` (e.g., restricted private browsing) safely fall back to `'light'`.
- Changes in one tab automatically propagate to other open tabs via the `window` `storage` event.

---

## 5. Screens & Components Updated

All CSS Modules were audited and verified via automated regex scan to contain **zero leftover hardcoded hex/RGB/HSL color values** outside `tokens.css`.

- **Selector integrated into:** `AuthLayout` (Login & Signup), `FeedPage`, `SearchPage`, `Profile`, `EditProfile`, `PostDetailPage`.
- **CSS Modules migrated to semantic theme tokens:**
  - `src/layouts/AuthLayout.module.css`
  - `src/components/auth/AuthForm.module.css`
  - `src/components/auth/PasswordInput.module.css`
  - `src/components/posts/CommentsSection.module.css`
  - `src/components/posts/FeedToolbar.module.css`
  - `src/components/posts/PostCard.module.css`
  - `src/components/posts/PostComposer.module.css`
  - `src/components/posts/PostList.module.css`
  - `src/components/profile/FollowListModal.module.css`
  - `src/components/search/UserResultCard.module.css`
  - `src/pages/EditProfile.module.css`
  - `src/pages/FeedPage.module.css`
  - `src/pages/PostDetailPage.module.css`
  - `src/pages/Profile.module.css`
  - `src/pages/SearchPage.module.css`

---

## 6. Accessibility Verification

### Computed WCAG Contrast Ratios

Measured programmatically using the WCAG 2.1 relative luminance formula:

| Theme | Text on Card | Secondary on Card | Muted on Card | Muted on Main | Primary on Card | Inverse Text on Primary |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Light** | `17.85:1` | `7.58:1` | `4.76:1` | `4.40:1`* | `5.17:1` | `5.17:1` |
| **Dark** | `15.94:1` | `11.76:1` | `6.81:1` | `7.25:1` | `6.87:1` | `7.41:1` |
| **Midnight Blue** | `16.17:1` | `10.78:1` | `6.56:1` | `7.12:1` | `7.27:1` | `7.68:1` |
| **Emerald** | `16.31:1` | `11.83:1` | `7.34:1` | `8.05:1` | `8.94:1` | `9.33:1` |
| **Sunset** | `16.44:1` | `8.50:1` | `5.97:1` | `5.63:1` | `5.07:1` | `5.18:1` |

*\*Note: Pre-existing Light theme `--color-text-muted` (`#64748b`) on `--color-bg-main` (`#f4f6f9`) measures `4.40:1` (0.10 below AA normal-text `4.5:1`). All text on card surfaces passes AA across all 5 themes.*

### Keyboard & Screen Reader Support

- `ThemeSelector` trigger exposes `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`, and descriptive `aria-label` (`Theme: <name>. Change theme`).
- Dropdown listbox uses `role="listbox"` with `role="option"`, `aria-selected`, `aria-labelledby` (theme name), and `aria-describedby` (description) so assistive technology announces name and description separately.
- Full keyboard support: `ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Space`, and `Escape` (closes menu and restores focus to trigger).
- Non-color-only active indication: border highlight + tint + visible `✓ Active` text badge.
- Global `prefers-reduced-motion: reduce` rule remains enforced across theme transitions.

---

## 7. Responsive Layout Rules

- **Desktop (`1024px`, `1440px`):** Inline `Theme` trigger button with swatch and label; anchored `272px` dropdown menu (`right: 0` / `left: 0`).
- **Tablet (`768px`):** Same anchored dropdown with comfortable spacing and `max-width: calc(100vw - 24px)`.
- **Mobile (`360px`, `390px`):** Trigger and all option rows use `min-height: 44px` touch targets. Below `480px`, compact headers hide the `"Theme"` text label (retaining swatch + caret + accessible `aria-label`) and switch the menu to `position: fixed; top: 62px; right: 12px; width: min(280px, calc(100vw - 24px))` so it never clips or causes horizontal overflow. On `FeedPage` (`<= 420px`), nav link and logout padding tighten to fit cleanly alongside the logo. On `AuthLayout` (`<= 767px`), the theme selector sits in a top-right static bar above the card.

---

## 8. Test & Build Results

- **Backend test suite (`npm test`):** **110 / 110 passed** (14 suites, `0` failed) — zero regression.
- **Frontend test suite (`npm test -- --run`):** **69 / 69 passed** (11 files, `0` failed, `0` React `act()` warnings), including **8 new tests** in `frontend/src/tests/theme.test.jsx` covering:
  - Default Light theme when storage is empty
  - Safe fallback for invalid stored value
  - Safe fallback when `localStorage` throws
  - Switching across all 5 themes (`data-theme`, `localStorage`, `aria-selected`, `Active` badge)
  - Persistence across remount (simulated refresh)
  - Full keyboard navigation (`ArrowDown`, `ArrowUp`, `Home`, `End`, `Enter`, `Escape`)
  - Persistence across logout/login + verifying `localStorage` stores only `postearn_theme`
  - Cross-tab synchronization via `storage` event
- **Frontend production build (`npm run build`):** **Succeeded** (`153` modules transformed, `dist/index.html 0.92 kB`, `dist/assets/index-2BPfu9lK.css 71.50 kB`, `dist/assets/index-j3TWE2Hi.js 430.07 kB`, built in `4.93s`).

---

## 9. Remaining Limitations

- **Live visual browser QA:** Automated jsdom/Vitest tests verify logic, ARIA semantics, and persistence, and CSS math verifies contrast and widths, but manual visual inspection across physical devices/browsers (`360px`–`1440px`, especially all 5 themes on real mobile Safari/Chrome) is recommended after deployment.
- **Light theme muted text on main background:** `#64748b` on `#f4f6f9` measures `4.40:1` (preserved from the original Light palette); darkening it slightly (e.g. `#586578`) in a future polish pass would lift it above `4.5:1`.
- **No server-side theme sync:** By design for Phase 21, theme preference is stored locally in `localStorage` (not in MongoDB), keeping the strictly two-collection (`users`, `posts`) schema untouched.
