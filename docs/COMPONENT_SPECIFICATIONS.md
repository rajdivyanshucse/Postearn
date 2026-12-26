# Postearn — Component Specifications

> **Document Status:** Provisional Draft (Phase 2 — UI/UX Architecture & Design System)  
> **Styling Target:** React JSX + **CSS Modules** referencing `src/styles/tokens.css`.  
> **Reference Status:** ⚠️ `reference/taskplanet-social-reference.pdf` was unavailable; component aesthetics should be double-checked once the PDF is provided.

Every component below defines its **purpose**, **dimensions**, **visual properties**, **interaction states**, and **responsive behaviour**.

---

## 1. Primary Button (`Button` — `variant="primary"`)
- **Purpose:** Trigger primary actions (Log In, Sign Up, Publish Post, Save Changes, Follow).
- **Dimensions:** Height `40px` desktop (`md`), `36px` compact (`sm`), `44px` mobile/auth (`lg`); horizontal padding `16px–20px`; min-width `88px` (or `100%` for auth forms).
- **Visual Properties:** Background `--color-primary`, text `--color-text-inverse`, `--text-base` (`14px`, weight `600`), radius `--radius-md` (`8px`), no border, `--shadow-xs`. Icon gap `--space-2` (`8px`).
- **Interaction States:**
  - *Hover:* `--color-primary-hover`.
  - *Active:* `--color-primary-active`, `scale(0.98)`.
  - *Focus:* `2px solid --color-primary` ring with `2px` offset.
  - *Disabled:* `--color-disabled-bg` / `--color-disabled-text`, `cursor: not-allowed`.
  - *Loading:* Displays inline `16px` spinner; keeps label or "Saving..." text; disables clicks (`aria-busy="true"`).
- **Responsive Behaviour:** Full width (`width: 100%`) on auth forms and mobile primary form CTAs; inline auto-width inside cards/headers on desktop.

## 2. Secondary Button (`Button` — `variant="secondary"` / `"outline"` / `"danger"`)
- **Purpose:** Cancel actions, Edit Profile, Following toggle (neutral state), Load More, and destructive confirmations (`danger` variant).
- **Dimensions:** Same size scale as Primary Button (`36px` / `40px` / `44px`).
- **Visual Properties:**
  - *Secondary:* Background `--color-secondary-subtle`, text `--color-text-primary`, border `1px solid --color-border`.
  - *Outline:* Transparent bg, text `--color-secondary`, border `1px solid --color-border-strong`.
  - *Danger:* Background `--color-error`, text `--color-text-inverse` (or subtle red outline for menu rows).
  - Radius `--radius-md` (`8px`), weight `500`–`600`.
- **Interaction States:** Hover darkens border/bg slightly (`--color-border-strong` or `#E2E8F0`); danger hover `#B91C1C`; active, focus, disabled, loading mirror Primary Button.
- **Responsive Behaviour:** Pairs cleanly in horizontal row on desktop/modal footer (`gap: 12px`); stacks full-width (primary on top or right-aligned concise pair) on mobile `< 480px`.

## 3. Icon Button (`IconButton`)
- **Purpose:** Compact chrome triggers: overflow menu (`⋮`), modal close (`×`), password visibility eye toggle, mobile search icon, clear search, remove image overlay, back arrow.
- **Dimensions:** Desktop `36px × 36px` (compact `32px`); Mobile minimum hit area `44px × 44px`. Icon glyph `18px–20px`.
- **Visual Properties:** Transparent background by default, icon `--color-text-secondary`, radius `--radius-full` (`9999px`) or `--radius-md` (`8px`). Mandatory `aria-label`.
- **Interaction States:** Hover fills `--color-secondary-subtle` and darkens icon to `--color-text-primary` (or `--color-error` bg tint for destructive icons); focus ring visible; disabled `opacity: 0.45`.
- **Responsive Behaviour:** Expands touch target padding on `< 768px` without enlarging the visible glyph awkwardly.

## 4. Input (`Input`)
- **Purpose:** Single-line data entry (Email, Password, Name, Username, Search bar).
- **Dimensions:** Height `40px` desktop, `44px` mobile/auth; horizontal padding `12px` (`40px` right padding if visibility/clear icon present, `38px` left padding for search icon).
- **Visual Properties:** Label above (`--text-base` weight `500`, `--color-text-primary`, `6px` gap). Field bg `--color-bg-card`, border `1px solid --color-border-strong`, radius `--radius-md` (`8px`), text `--text-base` desktop / `--text-md` (`16px`) mobile (prevents iOS zoom). Placeholder `--color-text-muted`.
- **Interaction States:**
  - *Hover:* Border `#94A3B8`.
  - *Focus:* Border `--color-primary`, soft outer halo `0 0 0 3px rgba(37, 99, 235, 0.15)`.
  - *Error:* Border `--color-error`, subtle red focus halo, error text (`--text-xs`, `--color-error`) below input.
  - *Disabled:* Bg `--color-bg-surface`, text `--color-disabled-text`, `cursor: not-allowed`.
- **Responsive Behaviour:** Always `width: 100%` of parent container; font size bumped to `16px` on `< 768px`.

## 5. Textarea (`Textarea`)
- **Purpose:** Multi-line entry for post composer (`max 1000`), comment box (`max 500`), and profile bio (`max 200`).
- **Dimensions:** Width `100%`; `min-height`: `120px` (post composer), `88px` (bio), `44px`–`64px` (comment box, auto-expands up to `140px`). Padding `12px`.
- **Visual Properties:** Same border, focus halo, radius (`--radius-md`), and text styling as `Input`. `resize: vertical` (disabled on auto-growing comment box). Integrated footer row right-aligned for live character counter (`--text-xs`, turns `--color-warning` at 90% limit and `--color-error` at >100%).
- **Interaction States:** Matches `Input` states (hover, focus, error, disabled).
- **Responsive Behaviour:** Compact vertical height on mobile so keyboard leaves preview/submit controls visible.

## 6. Avatar (`Avatar`)
- **Purpose:** Display user profile photo (from Cloudinary) or clean deterministic fallback initials.
- **Dimensions:** Size scale:
  - `xs`: `28px` (compact comment replies / micro chips)
  - `sm`: `32px` (navbar user chip, comment author)
  - `md`: `40px` (feed post author, user row)
  - `lg`: `56px` (user discovery card, sidebar summary)
  - `xl`: `96px` desktop / `76px` mobile (profile header, edit profile)
- **Visual Properties:** `border-radius: var(--radius-full)`, `object-fit: cover`, hairline border `1px solid --color-border`. Fallback renders user initials (1–2 uppercase chars) on soft deterministic muted tint with `--font-semibold`. `alt="<Name>'s avatar"`.
- **Interaction States:** Subtle brightness or ring tint on hover when wrapped in a profile link; focus ring matches link outline.
- **Responsive Behaviour:** Scales gracefully using `flex-shrink: 0` so avatars never squash into ovals in flex rows. Profile `xl` reduces from `96px` to `76px` on `< 768px`.

## 7. Post Card (`PostCard`)
- **Purpose:** Core content unit displaying a post across Social Feed, User Profile, Search Results, and Post Detail.
- **Dimensions:** Full width of column (`max-width: 640px` on feed, `720px` on detail). Padding `20px` desktop/tablet, `16px` mobile.
- **Visual Properties:** Background `--color-bg-card`, border `1px solid --color-border`, radius `--radius-lg` (`12px`), `--shadow-xs`. Structure top-to-bottom:
  1. **Header:** `Avatar (md)` + Name (`--text-md`, `600`) + `@username · timestamp` (`--text-sm`, muted) + right-aligned owner overflow `IconButton` (`⋮`) when `isOwner === true`.
  2. **Body Text:** `--text-post` (`15px`, line-height `1.55`), `white-space: pre-wrap`, `overflow-wrap: anywhere`. Feed truncates long posts (`~4–5 lines` or `~280 chars`) with "Read more" link to detail/expand.
  3. **Image (Optional):** Full-bleed inside card inner width, radius `--radius-md`, border `1px solid --color-border`, `max-height: 520px`, `object-fit: cover` (`object-fit: contain` on detail lightbox). `loading="lazy"`.
  4. **Engagement Bar:** Hairline top divider (`1px solid --color-border`), flex row with gap `--space-4`: Like button (heart icon + count), Comment button (speech icon + count), optional Copy Link button.
- **Interaction States:** Like toggles immediately (`Liked` / `Unliked`); owner menu opens `Dropdown`; hover subtly lifts Engagement buttons; skeleton variant matches exact layout footprint to avoid CLS.
- **Responsive Behaviour:** Rounded `12px` card on desktop/tablet; full-width card with `16px` padding (optional edge-to-edge `border-radius: 0`, top/bottom border only) on `< 480px` to maximize horizontal reading space.

## 8. User Card / User Row (`UserCard` / `UserRow`)
- **Purpose:** Represent a user in **User Discovery** (card grid), **Followers / Following lists** (horizontal row), **Search Results** (row), and desktop **Who to Follow** sidebar (compact row).
- **Dimensions:**
  - *Row:* Min-height `68px`, padding `12px 16px`, horizontal flex.
  - *Card (Discovery grid):* Padding `20px`, vertical flex, min-height `200px`, button pinned bottom.
- **Visual Properties:** `--color-bg-card`, `1px solid --color-border`, radius `--radius-lg` (`12px`, rows inside grouped list share outer border with hairline dividers). Contains `Avatar`, Name (link), `@username`, truncated bio (1 line row / 2 lines card), optional follower count, and Follow/Following pill button.
- **Interaction States:** Subtle `--color-bg-surface` hover tint on row; Follow button switches between Primary (`Follow`) and Secondary/Outline (`Following`, optional hover label `Unfollow` with subtle error outline); hidden on own row.
- **Responsive Behaviour:** 3-col / 2-col card grid on desktop, 2-col on tablet, stacked horizontal rows on mobile.

## 9. Comment Item (`CommentItem`)
- **Purpose:** Render a single embedded comment inside `Post Comments` detail page.
- **Dimensions:** Horizontal flex (`Avatar sm` + flexible bubble/content column); vertical gap `--space-3` (`12px`) between comments; padding `12px 14px`.
- **Visual Properties:** Comment content sits inside a soft `--color-bg-surface` rounded box (`--radius-lg`, no heavy border) or clean flat row with bottom hairline divider. Displays author Name (`--text-base`, `600`), `@username` + timestamp (`--text-xs`, muted), comment text (`--text-base`, `1.5` line height), and subtle Delete `IconButton` (trash icon) visible **only** if authorized.
- **Interaction States:**
  - *Optimistic pending:* `opacity: 0.65`, meta shows `"Posting..."`.
  - *Deleting:* Disabled/muted state while API resolves.
  - *Delete hover:* Icon shifts to `--color-error`.
- **Responsive Behaviour:** Uses compact `28px` avatar and full remaining width on mobile (`min-width: 0` prevents overflow).

## 10. Modal (`Modal`)
- **Purpose:** Destructive confirmations (Delete Post, Delete Comment), unsaved-changes warnings, and full-size post image preview lightbox.
- **Dimensions:**
  - *Confirmation modal:* `max-width: 420px`, width `calc(100% - 32px)`, padding `24px`.
  - *Lightbox modal:* `max-width: 90vw`, `max-height: 90vh`.
- **Visual Properties:** `--color-bg-card`, `--radius-xl` (`16px`), `--shadow-lg`, backdrop `--color-bg-overlay`. Includes header (title + close `IconButton`), body text, and footer action buttons (`Cancel` + `Delete`/`Confirm`). Traps keyboard focus, closes on `Escape` and backdrop click (unless busy submitting).
- **Interaction States:** Smooth `180ms` fade + subtle scale (`0.97 → 1`) enter; confirm button shows loading spinner while mutation runs and prevents premature close.
- **Responsive Behaviour:** Centered dialog on desktop/tablet; compact centered dialog with `16px` horizontal viewport margin (or bottom-sheet style confirmation) on mobile.

## 11. Dropdown (`Dropdown`)
- **Purpose:** Post overflow menu (`Edit Post`, `Delete Post`, `Copy Link`) and top-bar user account menu (`View Profile`, `Edit Profile`, `Log Out`).
- **Dimensions:** Min-width `176px`, max-width `220px`, item height `40px` (`44px` on mobile), padding `6px`.
- **Visual Properties:** `--color-bg-card`, `1px solid --color-border`, radius `--radius-md` (`8px`), `--shadow-md`, `--z-dropdown`. Items: icon (`16px`) + label (`--text-base`, `500`), radius `--radius-sm`. Destructive item uses `--color-error`.
- **Interaction States:** Item hover `--color-bg-surface` (destructive hover `--color-error` subtle `#FEF2F2`); keyboard navigation (`ArrowUp`/`ArrowDown`, `Enter`, `Escape`); closes on outside click.
- **Responsive Behaviour:** Anchored right below trigger with viewport edge-flip guard so menus never clip past screen edges on mobile.

## 12. Toast (`Toast`)
- **Purpose:** Non-blocking feedback for completed actions or recoverable errors (post created, profile saved, link copied, like rollback error, session expired notice).
- **Dimensions:** `min-width: 280px`, `max-width: 400px`, padding `12px 16px`, gap `10px`.
- **Visual Properties:** `--color-bg-card`, left accent bar (`4px` solid semantic color), `1px solid --color-border`, `--radius-md`, `--shadow-md`, `--z-toast`. Semantic icon + message (`--text-base`) + dismiss `IconButton`. `role="status"` (`role="alert"` for errors).
- **Interaction States:** Auto-dismisses after `3.5s` (success/info) or `5s` (error); pauses timer on hover; manual close button.
- **Responsive Behaviour:** Bottom-right stack on desktop/tablet (`bottom: 24px; right: 24px`); top-center or above bottom nav (`bottom: 76px`) full-margin (`left: 16px; right: 16px`) on mobile.

## 13. Tabs (`Tabs`)
- **Purpose:** Switch views within Social Feed (`All Posts` | `Following`), Followers/Following (`Followers` | `Following`), and Search Results (`All` | `Users` | `Posts`).
- **Dimensions:** Container height `44px`, tab padding `0 16px`, bottom border `1px solid --color-border`.
- **Visual Properties:** Active tab uses `--color-primary`, weight `600`, and `2px solid --color-primary` bottom indicator. Inactive tabs use `--color-text-secondary`, weight `500`. `role="tablist"` / `role="tab"` / `aria-selected`.
- **Interaction States:** Hover tints inactive tab bg `--color-bg-surface` and text `--color-text-primary`; focus outline visible.
- **Responsive Behaviour:** Equal-width flex tabs on mobile for 2-tab switchers; horizontally scrollable pill/underline tabs (`overflow-x: auto; white-space: nowrap`) when 3+ tabs don't fit comfortably.

## 14. Loading Skeleton (`Skeleton`)
- **Purpose:** Maintain perceived speed and prevent layout shift during API fetches and Render free-tier cold starts.
- **Dimensions:** Matches target element footprint (`PostCardSkeleton`, `UserRowSkeleton`, `ProfileHeaderSkeleton`).
- **Visual Properties:** `--color-skeleton-base` (`#E2E8F0`) with soft shimmer sweep (`--color-skeleton-shine`) running `1.4s ease-in-out infinite`; static muted block when `prefers-reduced-motion: reduce`. `aria-hidden="true"`.
- **Interaction States:** Non-interactive (`pointer-events: none`).
- **Responsive Behaviour:** Scales identically to real cards across all breakpoints.

## 15. Empty State (`EmptyState`)
- **Purpose:** Communicate zero-content states helpfully (empty feed, no comments yet, no posts on profile, zero followers/following, no search matches, no users left to discover).
- **Dimensions:** Centered block inside container, `max-width: 360px`, padding `48px 24px`, vertical gap `12px`.
- **Visual Properties:** Soft circular icon badge (`56px`, `--color-bg-surface`, icon `--color-text-muted`), heading (`--text-lg`, `600`), concise explanation (`--text-base`, `--color-text-secondary`), optional primary/secondary CTA button.
- **Interaction States:** Optional CTA follows standard Button states.
- **Responsive Behaviour:** Reduces vertical padding slightly (`36px 20px`) on mobile.

## 16. Pagination (`Pagination` — "Load More")
- **Purpose:** Load additional pages across Feed, Profile Posts, Comments, Followers/Following, Discovery, and Search without jarring page jumps.
- **Dimensions:** Centered container (`margin: 16px 0 32px`), Secondary/Outline Button height `40px` (`44px` mobile), `min-width: 160px`.
- **Visual Properties:** Outline button `"Load more"`, followed by muted end-of-list caption (`"You're all caught up"`, `--text-sm`, `--color-text-muted`) when `hasMore === false`.
- **Interaction States:** Loading state swaps label to spinner + `"Loading..."` and disables button; error state shows inline `"Retry"` button.
- **Responsive Behaviour:** Auto-width centered on desktop/tablet; full width (`calc(100% - 32px)` or `100%`) on mobile.

## 17. Navigation Item (`NavItem`)
- **Purpose:** Primary route navigation inside desktop left sidebar and mobile bottom navigation bar.
- **Dimensions:**
  - *Desktop Left Sidebar:* Height `44px`, full sidebar width, padding `0 12px`, icon `20px`, gap `12px`.
  - *Tablet Icon Rail (optional):* `48px × 48px` centered icon with tooltip/label.
  - *Mobile Bottom Bar:* Flex-equal item, height `60px`, vertical icon (`22px`) + label (`11px–12px`).
- **Visual Properties:** Radius `--radius-md` (`8px`) on sidebar. Inactive: `--color-text-secondary`, weight `500`. Active: `--color-primary-subtle` background (sidebar), `--color-primary` text & filled/emphasized icon, weight `600`, `aria-current="page"`.
- **Interaction States:** Hover fills `--color-secondary-subtle` (desktop); active press scale `0.97`; visible focus ring.
- **Responsive Behaviour:** Transitions cleanly from vertical left-sidebar row (`>= 1024px`) → compact icon+label sidebar (`768px–1023px`) → bottom tab bar (`< 768px`).
