# Postearn — Responsive Design Specification

> **Document Status:** Provisional Draft (Phase 2 — UI/UX Architecture & Design System)  
> **Strategy:** **Desktop-first CSS** (`@media (max-width: 1023px)` for Tablet, `@media (max-width: 767px)` for Mobile) with intentional per-viewport layout shifts — **never** a shrunken desktop clone.

---

## 1. Breakpoint Definitions

| Tier | Range | CSS Media Query | Primary Target Devices |
| :--- | :--- | :--- | :--- |
| **Desktop** | `>= 1024px` | Base styles (default) | Laptops, desktops (`1024px`–`1440px+`) |
| **Tablet** | `768px – 1023px` | `@media (max-width: 1023px)` | iPads, small laptops, landscape large tablets |
| **Mobile** | `< 768px` | `@media (max-width: 767px)` | Smartphones (`360px`–`430px` primary audit target: `375px`) |

*(Optional micro-refinement inside Mobile at `@media (max-width: 479px)` for edge-to-edge feed cards and stacked modal buttons.)*

---

## 2. Structural Behaviour Across Breakpoints

| Element | Desktop (`>= 1024px`) | Tablet (`768px – 1023px`) | Mobile (`< 768px`) |
| :--- | :--- | :--- | :--- |
| **Top Header** | `64px` sticky; Brand left, full Search bar center (`max 360px`), Avatar menu right | `64px` sticky; Brand left, compact Search bar (`max 260px`), Avatar menu right | `56px` sticky; Brand left, Search icon button (opens `/search`) + Avatar menu right |
| **Left Navigation Sidebar** | `240px` sticky vertical rail with icon + full text labels + Primary `Create Post` button | Collapsed `76px` sticky **icon rail** (centered `22px` icons with `title` tooltips + `+` button) | **Removed**; replaced by fixed `60px` **bottom tab bar** (`Feed`, `Discover`, `Create +`, `Search`, `Profile`) respecting `env(safe-area-inset-bottom)` |
| **Right Sidebar** (Feed only) | `280px` sticky (`My Summary` + `Who to Follow`) | **Hidden** (reclaimed for comfortable feed reading width) | **Hidden** (accessible via `Discover` bottom tab) |
| **Feed Column Width** | Centered `minmax(0, 640px)` between sidebars | Centered `max-width: 640px` beside `76px` icon rail | `100%` viewport width (no sidebars) |
| **Detail / Search Width** | Centered `max-width: 720px` | Centered `max-width: 680px` | `100%` viewport width |
| **Discovery Grid** | `3 columns` (`repeat(3, minmax(0, 1fr))`), drops to `2 columns` below `1180px` | `2 columns` (`repeat(2, minmax(0, 1fr))`) | **Switches to `1 column` horizontal `UserRow` list** (compact height, easy thumb tapping) |
| **Post Card Layout** | `12px` radius, `1px` border, `20px` padding, `16px` vertical gap | `12px` radius, `1px` border, `20px` padding, `16px` vertical gap | `16px` padding, `12px` gap; on `< 480px`, `border-radius: 0`, hairline top/bottom borders for maximum text room |
| **Post Image Scaling** | `width: 100%; max-height: 520px; object-fit: cover; border-radius: 8px` | `width: 100%; max-height: 460px; object-fit: cover` | `width: 100%; max-height: 380px; object-fit: cover` (`object-fit: contain` inside Lightbox modal) |
| **Profile Header** | Horizontal: `96px` avatar + name/bio left, action button top-right, stats inline | Same horizontal layout with `84px` avatar | Stacked: `76px` avatar, name/username/bio, full-width `Follow` / `Edit Profile` button, 3-column evenly spaced stats bar |
| **Comment Input** | Card-embedded box directly above/below comments | Card-embedded box | Compact sticky bottom composer bar with safe-area padding |
| **Modals** | Centered card (`max-width: 420px`), `24px` padding, `16px` radius | Centered card (`max-width: 420px`), `24px` padding | Centered dialog with `16px` side margin (`calc(100% - 32px)`) or bottom-sheet confirmation; stacked buttons on `< 480px` |
| **Dropdown Menus** | Anchored beneath trigger (`min-width: 176px`), shadow lift | Same anchored dropdown | Edge-aware placement (`right: 0`, flips up if near bottom) with `44px` tall menu items |
| **Toasts** | Bottom-right corner (`24px` inset) | Bottom-right corner (`20px` inset) | Full-width banner above bottom nav (`bottom: 72px; left: 16px; right: 16px`) |
| **Forms** | Centered card (`440px` auth, `600px–640px` profile/post), inline Cancel/Submit pair | Same centered cards | Full-width inputs (`16px` font to block iOS zoom), `44px` height, full-width primary Submit buttons |

---

## 3. Touch Target & Readability Rules

- **Minimum Touch Target (Mobile `< 768px`):** `44px × 44px` hit area for every button, `IconButton`, Like toggle, Comment button, bottom-nav item, and dropdown row (visually smaller icons use transparent padding to meet `44px`).
- **Input Font Floor on Mobile:** Always `>= 16px` (`--text-md`) on `<input>` and `<textarea>` under `768px` to eliminate iOS Safari automatic zoom-on-focus.
- **No Horizontal Overflow:** Global `overflow-x: hidden` is **not** used as a band-aid; instead flex/grid children specify `min-width: 0`, images use `max-width: 100%; height: auto`, and long usernames/URLs/words apply `overflow-wrap: anywhere`.
- **Safe Area Support:** Fixed bottom nav and mobile sticky bars include `padding-bottom: env(safe-area-inset-bottom)`.
- **Hover Guard:** Wrap decorative hover transforms/tints in `@media (hover: hover) and (pointer: fine)` so touch taps never leave sticky hover artifacts on mobile.

---

## 4. Responsive Verification Matrix (Used in Phase 11 & Phase 18)

| Audit Viewport | Width × Height | Key Checks |
| :--- | :---: | :--- |
| Large Desktop | `1440 × 900` | Balanced 3-column feed, centered `1200px` max container, no awkward whitespace |
| Standard Laptop | `1024 × 768` | Left nav + feed + right sidebar fit without horizontal scroll; Discovery cleanly 2–3 cols |
| Tablet Portrait | `768 × 1024` | Icon rail active, right sidebar hidden, comfortable reading width |
| Mobile Standard | `375 × 812` | Bottom nav visible, `44px` targets, no clipped dropdowns, clean image scaling, no iOS zoom |
| Small Mobile | `360 × 640` | Auth forms, stats bar, tabs, compact header (`<= 420px`), `44px` controls, and modal buttons fit with zero overflow |

---

## 5. Phase 17 Implementation Reality Note

The implemented application uses a clean single-column centered reading shell (`640px` feed/search/post-detail, `600px` edit-profile, `680px` profile, `1040px` sticky top header) without sidebars or bottom tab bars. All Phase 17 touch-target (`44px`), `16px` mobile input/select font, `overflow-wrap: anywhere`, `overflow-x: clip`, and `prefers-reduced-motion` rules have been applied directly to the live CSS Modules — see [RESPONSIVE_UI_AUDIT.md](./RESPONSIVE_UI_AUDIT.md) and [UI_ACCESSIBILITY_AUDIT.md](./UI_ACCESSIBILITY_AUDIT.md). Interactive Chrome visual verification remains pending (`DevToolsActivePort` unavailable).
