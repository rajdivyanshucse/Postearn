# Postearn — Design System & Token Specification

> **Document Status:** Provisional Draft (Phase 2 — UI/UX Architecture & Design System)  
> **Reference Status:** ⚠️ `reference/taskplanet-social-reference.pdf` was **not found** in the repository or parent workspace (`C:\projects\Postearn\Postearn`). All tokens and visual patterns below are **provisional** and grounded in modern social-posting UX best practices. Any TaskPlanet-specific visual adjustments (exact brand hues, card chrome, tab style, density) must be validated once the PDF is supplied.  
> **Implementation Target:** React.js (JSX) + **CSS Modules + Global CSS Custom Properties** (`src/styles/tokens.css`, `src/styles/global.css`). **No Tailwind CSS. No TypeScript. No external UI component library.**

---

## 1. Design Direction & Principles

- **Clean & Content-First:** Calm light-gray canvas (`#F4F6F9`) framing crisp white cards (`#FFFFFF`) so user text and Cloudinary photography carry the visual focus.
- **Original Identity:** Inspired by modern social feed ergonomics (not copied TaskPlanet branding, task widgets, or earning chrome).
- **Desktop-First, Truly Responsive:** Engineered for comfortable `1024px–1440px+` desktop browsing with dedicated tablet and mobile compositions (never a shrunken desktop clone).
- **Restraint Over Decoration:** Hairline `1px` borders, subtle single-layer shadows only on elevated layers, solid brand colors (no loud multi-stop gradients), purposeful micro-transitions (`150ms ease`).
- **Accessibility Built In:** Minimum WCAG AA contrast (`>= 4.5:1` for body text, `>= 3:1` for UI icons/borders), visible `:focus-visible` outlines, semantic HTML, and `>= 44px` touch targets on mobile.
- **Reduced Motion Respect:** All animations honor `@media (prefers-reduced-motion: reduce)`.

---

## 2. Color Tokens (`:root` Specification)

### A. Brand & Accent Palette

| Token | CSS Variable | Hex | Usage | Contrast Note |
| :--- | :--- | :--- | :--- | :--- |
| **Primary** | `--color-primary` | `#2563EB` | Primary CTAs, active nav icon/label, links, focus ring | `5.17:1` on `#FFFFFF` |
| **Primary Hover** | `--color-primary-hover` | `#1D4ED8` | Primary button hover, link hover | `6.70:1` on `#FFFFFF` |
| **Primary Active** | `--color-primary-active` | `#1E40AF` | Primary button pressed state | `8.59:1` on `#FFFFFF` |
| **Primary Subtle** | `--color-primary-subtle` | `#EFF6FF` | Active nav pill bg, selected tab tint, soft highlights | Pair with `--color-primary-hover` |
| **Secondary** | `--color-secondary` | `#475569` | Secondary button text, neutral active icons, outline actions | `7.58:1` on `#FFFFFF` |
| **Secondary Hover** | `--color-secondary-hover` | `#334155` | Hover state for secondary controls | `10.3:1` on `#FFFFFF` |
| **Secondary Subtle** | `--color-secondary-subtle` | `#F1F5F9` | Secondary button bg, hover fill on ghost/icon buttons | Pair with `--color-text-primary` |

### B. Neutrals, Surfaces & Borders

| Token | CSS Variable | Hex | Usage |
| :--- | :--- | :--- | :--- |
| **Main Background** | `--color-bg-main` | `#F4F6F9` | Global page canvas behind cards and sidebars |
| **Surface Background** | `--color-bg-surface` | `#F8FAFC` | Nested wells, comment bubbles, composer fill, skeleton base, hover rows |
| **Card Background** | `--color-bg-card` | `#FFFFFF` | Post cards, profile header, auth card, modals, dropdowns, top bar |
| **Overlay Scrim** | `--color-bg-overlay` | `rgba(15, 23, 42, 0.55)` | Modal backdrop, mobile sheet dimmer |
| **Primary Text** | `--color-text-primary` | `#0F172A` | Headings, post body, user names, active tabs |
| **Secondary Text** | `--color-text-secondary` | `#475569` | Bios, `@username`, card subtitles, inactive nav labels |
| **Muted Text** | `--color-text-muted` | `#64748B` | Timestamps, placeholders, character counters, helper text (`4.76:1` on white) |
| **Inverse Text** | `--color-text-inverse` | `#FFFFFF` | Text on solid primary/danger/dark toast surfaces |
| **Border (Default)** | `--color-border` | `#E2E8F0` | Card edges, dividers, header/sidebar separators |
| **Border (Strong)** | `--color-border-strong` | `#CBD5E1` | Input/textarea resting borders, hover card emphasis |

### C. Semantic & Interactive State Colors

| Token | CSS Variable | Hex | Subtle Bg Token | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Success** | `--color-success` | `#16A34A` | `#F0FDF4` (text `#15803D`, border `#BBF7D0`) | Post published, profile saved, success toasts |
| **Warning** | `--color-warning` | `#D97706` | `#FFFBEB` (text `#B45309`, border `#FDE68A`) | Approaching character limit, session warning, soft alerts |
| **Error / Danger** | `--color-error` | `#DC2626` | `#FEF2F2` (text `#B91C1C`, border `#FECACA`) | Validation errors, delete confirmation, API failures |
| **Like (Active)** | `--color-like` | `#E11D48` | `#FFF1F2` (hover `#BE123C`) | Liked heart icon & count highlight (warm rose, distinct from primary blue) |
| **Disabled Bg** | `--color-disabled-bg` | `#E2E8F0` | — | Disabled buttons and read-only filled controls |
| **Disabled Text** | `--color-disabled-text` | `#94A3B8` | — | Disabled labels, icons, inactive borders |
| **Skeleton Shimmer** | `--color-skeleton-base` / `--color-skeleton-shine` | `#E2E8F0` / `#F1F5F9` | — | Loading placeholder pulse gradient |

> **Color Rule:** Do **not** introduce ad-hoc hex values inside `.module.css` files. Always reference tokens from `tokens.css`.

---

## 3. Typography Tokens

### Font Family
- **Primary (`--font-sans`):** `'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`
  *(Inter can be loaded cleanly via Google Fonts or `@fontsource`, falling back seamlessly to native system UI fonts.)*
- **Monospace (`--font-mono`):** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` *(reserved only for rare technical error codes if needed).*

### Type Scale & Hierarchy

| Style Role | CSS Variable | Size | Weight | Line Height | Letter Spacing | Usage |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Display / 404** | `--text-3xl` | `32px` (`2rem`) | `700` | `1.20` | `-0.02em` | Auth hero title, 404 status heading |
| **Page Title (H1)** | `--text-2xl` | `24px` (`1.5rem`) | `700` | `1.25` | `-0.015em` | Profile display name, page headings (Discover, Search) |
| **Section Heading (H2)** | `--text-xl` | `20px` (`1.25rem`) | `600` | `1.30` | `-0.01em` | Auth card title, modal title, Feed heading |
| **Card Title (H3)** | `--text-lg` | `18px` (`1.125rem`) | `600` | `1.35` | `-0.005em` | Sidebar card heading, empty-state title |
| **Emphasized Body** | `--text-md` | `16px` (`1rem`) | `600` | `1.45` | `0` | Author names, navbar brand wordmark, input text on mobile (prevents iOS auto-zoom) |
| **Post Body** | `--text-post` | `15px` (`0.9375rem`) | `400` | `1.55` | `0` | Main post content, detail-page prose |
| **UI Body / Base** | `--text-base` | `14px` (`0.875rem`) | `400` / `500` | `1.50` | `0` | Comments, buttons, nav labels, form labels, bio |
| **Small / Meta** | `--text-sm` | `13px` (`0.8125rem`) | `400` / `500` | `1.40` | `0` | `@username`, timestamps, action counts, toast subtext |
| **Label / Badge** | `--text-xs` | `12px` (`0.75rem`) | `500` / `600` | `1.35` | `0.01em` | Character counters, helper errors, micro badges, mobile bottom nav label |

### Font Weights
- `--font-regular: 400` — body text, comments, timestamps
- `--font-medium: 500` — nav items, tabs, form labels, secondary metadata
- `--font-semibold: 600` — buttons, author names, headings, counts
- `--font-bold: 700` — brand wordmark, profile name, page titles

---

## 4. Spacing Scale (4px Base Grid)

| Token | Value | Primary Usage |
| :--- | :---: | :--- |
| `--space-1` | `4px` | Icon-to-count gap, tight label-to-hint gap |
| `--space-2` | `8px` | Inline button icon gap, chip padding, small stack gap |
| `--space-3` | `12px` | Avatar-to-author text gap, compact card inner gap, comment item gap |
| `--space-4` | `16px` | Standard mobile padding, feed card vertical gap, form field spacing |
| `--space-5` | `20px` | Desktop post card internal padding, modal body padding |
| `--space-6` | `24px` | Section spacing, layout column gap, desktop container horizontal padding |
| `--space-8` | `32px` | Auth card padding, empty-state vertical padding, major section breaks |
| `--space-10` | `40px` | Page bottom breathing room |
| `--space-12` | `48px` | Large empty-state / 404 separation |
| `--space-16` | `64px` | Desktop header clearance / hero spacing |

### Spacing Guidelines
- **Component internal padding:** `16px` mobile, `20px` desktop for cards; `24px` for modals.
- **Stack gap between feed cards:** `16px` desktop/tablet, `12px` mobile.
- **Form field vertical gap:** `16px` between groups; `6px` (`--space-1` + `2px` or `--space-2`) between label and input.
- **Grid / sidebar column gap:** `24px` on desktop, `20px` on tablet.

---

## 5. Layout, Elevation & Radius Tokens

### Layout Dimensions

| Token | Value | Notes |
| :--- | :---: | :--- |
| `--layout-max-width` | `1200px` | Centered app shell max-width |
| `--header-height-desktop` | `64px` | Sticky top header (`>= 768px`) |
| `--header-height-mobile` | `56px` | Compact sticky top header (`< 768px`) |
| `--bottom-nav-height` | `60px` | Mobile fixed bottom nav (+ `env(safe-area-inset-bottom)`) |
| `--sidebar-left-width` | `240px` | Desktop left navigation column (`72px` collapsed icon rail on tablet optional) |
| `--sidebar-right-width` | `280px` | Desktop right suggestions/summary column |
| `--feed-max-width` | `640px` | Optimal reading width for Social Feed, Create/Edit Post, Followers/Following |
| `--detail-max-width` | `720px` | Post Comments detail & Search Results max-width |
| `--form-card-max-width` | `440px` | Login & Signup cards |
| `--discover-max-width` | `880px` | User Discovery multi-column grid |

### Border Radius Scale

| Token | Value | Usage |
| :--- | :---: | :--- |
| `--radius-sm` | `6px` | Small badges, icon buttons, tooltip chips |
| `--radius-md` | `8px` | Inputs, textareas, primary/secondary buttons, dropdown items |
| `--radius-lg` | `12px` | Post cards, user cards, comment wells, embedded post images |
| `--radius-xl` | `16px` | Modals, auth cards, featured composer panel |
| `--radius-full` | `9999px` | Avatars, follow pills, counter badges, circular FABs |

### Elevation / Shadows (Intentionally Subtle)

| Token | Value | Usage |
| :--- | :--- | :--- |
| `--shadow-none` | `none` | Flat inline elements, mobile edge-to-edge cards |
| `--shadow-xs` | `0 1px 2px rgba(15, 23, 42, 0.05)` | Default cards, buttons |
| `--shadow-sm` | `0 2px 6px rgba(15, 23, 42, 0.06)` | Sticky header subtle lift, hovered discovery cards |
| `--shadow-md` | `0 8px 20px rgba(15, 23, 42, 0.10)` | Dropdown menus, popovers, toast notifications |
| `--shadow-lg` | `0 16px 36px rgba(15, 23, 42, 0.16)` | Centered modals, lightbox dialog |

### Z-Index Scale

| Token | Value | Layer |
| :--- | :---: | :--- |
| `--z-base` | `0` | Page flow |
| `--z-sticky` | `100` | Sticky sidebars & tabs |
| `--z-header` | `200` | Top navigation bar & mobile bottom nav |
| `--z-dropdown` | `300` | Post overflow menus, user avatar menu |
| `--z-modal` | `400` | Confirmation & image lightbox modals |
| `--z-toast` | `500` | Transient notification toasts |

---

## 6. Motion & Interaction Timing

| Token | Value | Usage |
| :--- | :---: | :--- |
| `--transition-fast` | `120ms ease` | Hover color shifts, border transitions, focus rings |
| `--transition-base` | `180ms ease` | Modal fade/scale, dropdown reveal, tab indicator slide |
| `--transition-like` | `220ms cubic-bezier(0.17, 0.89, 0.32, 1.49)` | Subtle single-pop scale (`1 → 1.18 → 1`) on heart click |
| `--transition-skeleton` | `1.4s ease-in-out infinite` | Gentle opacity/shimmer pulse on skeletons |

---

## 7. Interaction State Matrix

| State | Visual Treatment | Applies To |
| :--- | :--- | :--- |
| **Default** | Token rest color, crisp hairline border (`--color-border`) | All interactive controls |
| **Hover** | Subtle background tint (`--color-secondary-subtle` or `--color-primary-hover`); `cursor: pointer`; desktop pointer devices only (`@media (hover: hover)`) | Buttons, cards, nav items, tabs, menu rows |
| **Active / Pressed** | Darker shade (`--color-primary-active`) or gentle `transform: scale(0.98)` | Buttons, icon buttons, like toggle |
| **Focus** | `outline: 2px solid var(--color-primary); outline-offset: 2px;` using `:focus-visible` (never `outline: none` without replacement) | Every keyboard-focusable control |
| **Selected / Current** | `--color-primary-subtle` background + `--color-primary` text/border-bottom (`2px solid`) | Active nav item, active tab, selected filter |
| **Disabled** | `--color-disabled-bg`, `--color-disabled-text`, `cursor: not-allowed`, `opacity: 0.7`, no hover shift | Buttons, inputs, submit locked while in flight |
| **Loading** | Inline `16px` spinner replacing icon or beside label; `aria-busy="true"`; button remains locked width to prevent layout shift | Submit buttons, pagination load-more, feed skeletons |
| **Success** | `--color-success` subtle banner/toast + check icon; auto-dismisses after `3.5s` | Post published, profile updated, link copied |
| **Error** | `--color-error` border on invalid input + `12px` error message below; dismissible banner for form/API errors | Validation failures, expired JWT notice, API errors |
| **Liked** | Filled heart icon in `--color-like` (`#E11D48`), count colored `--color-like`, `aria-pressed="true"`, optional soft rose hover bg (`#FFF1F2`), one-shot pop animation | Post Like button |
| **Unliked** | Outlined heart icon in `--color-text-secondary` (`#475569`), neutral count, `aria-pressed="false"`, rose tint preview on hover | Post Like button |

---

## 8. Immediate UI Update Strategy (Likes & Comments)

### Like / Unlike Toggle (Optimistic Update + Rollback)
1. **At `0ms` (User Click):** Immediately flip `hasLiked`, adjust `likesCount` (`+1` or `-1`), trigger one-shot heart pop (`220ms`), and set `aria-pressed`.
2. **In-Flight Guard:** Track a per-post pending ref/lock to collapse rapid double-clicks (or let atomic `$addToSet`/`$pull` stay idempotent).
3. **On API Success (`200 OK`):** Quietly reconcile `hasLiked` and `likesCount` with the authoritative server response (zero flicker).
4. **On API Failure:** Roll back `hasLiked` and `likesCount` to pre-click values and display a subtle error toast ("Couldn't update like. Please try again.").

### Comment Submission (Optimistic Append + In-Flight Lock)
1. **At `0ms` (Submit):** Validate trimmed non-empty text (`<= 500` chars). Lock submit button (`isSubmitting = true`, spinner visible) to prevent duplicate rapid submissions (`EC-08`).
2. **Immediate Append:** Insert a temporary pending comment item at the top/end of the thread (matching chosen sort order) with a subtle `0.65` opacity + "Posting..." label, clear input, and increment `commentsCount`.
3. **On API Success (`201 Created`):** Replace temporary item (matched by `tempId`) with the real server subdocument (`_id`, `createdAt`, populated author), restore `1.0` opacity, unlock submit button.
4. **On API Failure:** Remove temporary item, decrement `commentsCount`, restore user's draft text back into the input so nothing is lost, unlock submit button, and show an inline error message/toast.

---

## 9. CSS File Organization (Proposed for Phase 10+)

```text
frontend/src/styles/
├── tokens.css          # All :root variables from this document
├── reset.css           # Minimal modern CSS reset (box-sizing, margin, img max-width)
├── global.css          # Base typography, body background, focus-visible ring, scrollbar, utility a11y (.srOnly)
└── [Component].module.css  # Scoped styles per component/page importing CSS variables only
```

*No CSS files are created in Phase 2 — this layout is specification only.*
