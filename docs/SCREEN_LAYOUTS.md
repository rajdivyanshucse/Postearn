# Postearn — Screen Layouts & Architecture

> **Document Status:** Provisional Draft (Phase 2 — UI/UX Architecture & Design System)  
> **Reference Status:** ⚠️ `reference/taskplanet-social-reference.pdf` was unavailable. Wireframes and structural arrangements below are provisional and will be reviewed once the 18 screenshots are provided.

---

## Shared Authenticated App Shell

```text
Desktop (>= 1024px, max-width 1200px centered)
+-------------------------------------------------------------------------+
| HEADER (64px sticky): [Postearn Logo]   [Global Search Bar]   [Avatar v]|
+----------------+----------------------------------+---------------------+
| LEFT SIDEBAR   | MAIN CONTENT COLUMN              | RIGHT SIDEBAR       |
| (240px sticky) | (max 640px feed / 720px detail)  | (280px, Feed only)  |
| - Feed         |                                  | - My Quick Profile  |
| - Discover     |   [ Active Screen Content ]      | - Who to Follow     |
| - Search       |                                  |                     |
| - Profile      |                                  |                     |
| [+ Create Post]|                                  |                     |
+----------------+----------------------------------+---------------------+

Mobile (< 768px)
+-----------------------------------+
| HEADER (56px): [Logo] [Q] [Avatar]|
+-----------------------------------+
| MAIN CONTENT (100% width)         |
+-----------------------------------+
| BOTTOM NAV (60px fixed):          |
| [Feed] [Discover] [+] [Search][Me]|
+-----------------------------------+
```

*Left Sidebar navigation displays: Feed, Discover, Search, Profile, and a prominent Primary `Create Post` button. Right Sidebar appears only on **Social Feed** (hides cleanly on focused forms, profile, detail, and discovery views to reduce clutter).*

---

## 1. Login (`/login`)
- **Header:** Minimal top brand strip or centered brand mark inside auth layout (no authenticated navbar).
- **Sidebar:** None.
- **Main Content & Hierarchy:**
  - `AuthLayout` → subtle centered brand panel (desktop only: concise Postearn value prop, zero heavy gradients) + `LoginCard` (`max-width: 440px`, padding `32px`):
    - Heading (`Log in to Postearn`, H2) + muted subtitle
    - Inline `ErrorBanner` (invalid credentials, expired session notice)
    - `Input` (Email)
    - `Input` (Password + visibility eye `IconButton`)
    - Primary `Button` (`Log In`, full-width, `44px`)
    - Footer text link (`Don't have an account? Sign up` → `/signup`)
- **Spacing:** `16px` between inputs, `24px` above/below button, `32px` card padding (`24px` mobile).
- **Interactions:** Enter submits; inline validation on blur/submit; loading spinner prevents double click; redirects to `/feed` (or saved destination route) on success.
- **Desktop:** 2-column centered wrapper (subtle brand statement left, form card right) OR clean single centered card (`max-width: 440px`).
- **Tablet:** Single centered card with generous canvas margin.
- **Mobile:** Edge-comfortable card (`16px` outer margin, `24px` inner padding), full-width `44px` inputs/buttons (`16px` font).

---

## 2. Signup (`/signup`)
- **Header:** Same minimal guest brand layout as Login.
- **Sidebar:** None.
- **Main Content & Hierarchy:**
  - `SignupCard` (`max-width: 440px`, padding `32px`):
    - Heading (`Create your Postearn account`, H2)
    - Inline `ErrorBanner` (duplicate email / username `409`)
    - `Input` (Full Name)
    - `Input` (Username — helper hint: `letters, numbers, underscore`)
    - `Input` (Email)
    - `Input` (Password + toggle + min 8 chars hint)
    - `Input` (Confirm Password)
    - Primary `Button` (`Create Account`, full-width)
    - Footer link (`Already have an account? Log in` → `/login`)
- **Spacing:** `16px` between fields, `24px` before submit button.
- **Interactions:** Client validates matching passwords and username pattern before request; server conflict highlights exact field (`email` or `username`); auto-logs in and navigates to `/feed`.
- **Desktop / Tablet / Mobile:** Mirrors Login with scrollable viewport padding on mobile so soft keyboards never trap the Submit button.

---

## 3. Social Feed (`/` or `/feed`)
- **Header:** Shared top bar (`Logo` | `Global Search` | `Avatar Menu`).
- **Sidebar:** Left Navigation (`240px`) + Right Sidebar (`280px`: current-user mini summary card + `Who to Follow` card with 3–5 compact `UserRow` items and link `"See all"` → `/discover`).
- **Main Content & Hierarchy (`max-width: 640px`):**
  1. Quick Composer Prompt Card (`Avatar sm` + `"What's on your mind?"` pill trigger linking to `/posts/new` + photo shortcut icon).
  2. `Tabs` bar (`All Posts` | `Following` — optional tab confirmation pending PDF).
  3. Feed List: stack of `PostCard` items (or `PostCardSkeleton` × 3 during load).
  4. `Pagination` (`"Load more"` / `"You're all caught up"`).
  5. `EmptyState` (if 0 posts) with `Create Post` CTA, or inline error card with `Retry`.
- **Spacing:** `16px` vertical gap between prompt card, tabs, and `PostCard` items (`12px` on mobile).
- **Interactions:** Immediate optimistic like/unlike; click comment/post body to open `/posts/:postId`; owner overflow menu (`⋮`) opens `Edit` / `Delete` (with `Modal` confirmation); follow toggle in Right Sidebar.
- **Desktop:** Full 3-column grid (`240px | minmax(0, 640px) | 280px`, `24px` gaps).
- **Tablet:** 2-column layout (compact left nav `72px`–`200px` | centered feed column). Right sidebar hidden (or `"Discover people"` shortcut linked in nav).
- **Mobile:** Single-column feed, compact top header (`56px`), bottom nav bar (`60px`), optional edge-to-edge cards (`12px` vertical gap).

---

## 4. Create Post (`/posts/new`)
- **Header:** Shared top bar on desktop/tablet; focused header (`← Back` | `Create Post` | `Post` button) on mobile.
- **Sidebar:** Left Navigation only (desktop/tablet); no Right Sidebar to keep focus.
- **Main Content & Hierarchy (`max-width: 640px`):**
  - Elevated Composer Card (`padding: 24px` desktop, `16px` mobile):
    - Card title row (`← Back` + `Create Post`)
    - Author chip (`Avatar md` + Name + `@username`)
    - `Textarea` (`"Share an update, idea, or moment..."`, `min-height: 140px`, live counter `0 / 1000`)
    - Image Dropzone / Picker trigger (`Add Photo` — JPEG/PNG/WebP, max 5 MB)
    - Selected Image Preview box (`radius: 8px`, overlay `×` remove `IconButton`)
    - Inline validation error (`Empty post`, `Invalid file type`, `File > 5 MB`)
    - Footer action bar: `Cancel` (secondary) + `Publish Post` (primary, loading spinner during upload)
- **Spacing:** `16px` vertical spacing between author row, textarea, dropzone/preview, and footer actions.
- **Interactions:** Drag-and-drop or file picker; instant local preview; disabled submit until valid (`text` OR `image`) and locked while uploading; success toast + redirect to `/feed` (new post at top).
- **Desktop:** Centered `640px` composer inside shell.
- **Tablet:** Centered composer alongside compact left rail.
- **Mobile:** Full-width composer card with sticky action bar above mobile bottom clearance; large gallery/camera picker button.

---

## 5. Edit Post (`/posts/:postId/edit`)
- **Header:** Same pattern as Create Post (`← Back` | `Edit Post`).
- **Sidebar:** Left Navigation only (no Right Sidebar).
- **Main Content & Hierarchy (`max-width: 640px`):**
  - Same Composer Card structure pre-filled from `GET /api/posts/:postId`:
    - `Textarea` pre-populated with existing text
    - Existing image preview (if present) with `Replace Image` and `Remove Image` controls
    - New replacement image preview (replaces visual slot cleanly with `"Undo replacement"` option)
    - Validation notice if user clears both text and image
    - Action bar: `Cancel` + `Save Changes`
  - Guard states: `403 Forbidden` or `404 Not Found` render clean feedback card + `"Back to Feed"` CTA.
- **Spacing & Interactions:** Mirrors Create Post. Dirty-form warning if cancelling with unsaved edits.
- **Desktop / Tablet / Mobile:** Identical responsive rules to Create Post.

---

## 6. Post Comments (`/posts/:postId`)
- **Header:** Shared header + in-page Back bar (`← Back to Feed` | `Post`).
- **Sidebar:** Left Navigation only (no Right Sidebar).
- **Main Content & Hierarchy (`max-width: 720px`):**
  1. Full `PostCard` (untruncated text, full-aspect image clickable for Lightbox `Modal`, Like/Unlike, owner menu).
  2. Comments Section Card (or seamless stacked section):
     - Header: `Comments (N)`
     - Comment Composer: `Avatar sm` + auto-growing `Textarea` (`max 500` chars) + `Post Comment` primary button (in-flight lock)
     - List of `CommentItem` rows (`Avatar sm`, author link, timestamp, text, permitted delete `IconButton`)
     - `Pagination` (`"Load more comments"`) or `EmptyState` (`"No comments yet. Start the conversation!"`)
- **Spacing:** `16px` between post card and comments card; `12px` between comment items.
- **Interactions:** Immediate optimistic like toggle and immediate comment append; Delete opens confirmation `Modal`; Enter (with `Ctrl/Cmd+Enter` or button) submits safely without duplicate clicks.
- **Desktop:** Centered `720px` column inside shell.
- **Tablet:** Single main column alongside compact left nav.
- **Mobile:** Full-width post view; comment composer pins neatly as a sticky bottom bar above safe area (hiding global bottom nav while typing/viewing thread if preferred, or sitting cleanly above it).

---

## 7. User Profile (`/profile/:username`)
- **Header:** Shared top bar.
- **Sidebar:** Left Navigation only (no Right Sidebar).
- **Main Content & Hierarchy (`max-width: 680px`):**
  1. **Profile Header Card** (`padding: 24px` desktop / `20px` mobile):
     - Top row: `Avatar xl` (`96px` desktop / `76px` mobile) + right-aligned action button (`Edit Profile` if owner, else `Follow` / `Following` toggle)
     - Identity block: Display Name (H1, `24px`), `@username` (`--text-base`, muted), Bio (`--text-base`, optional)
     - Stats Row (clickable links): **`N` Posts** | **`N` Followers** (→ `/profile/:username/followers`) | **`N` Following** (→ `/profile/:username/following`)
     - Joined date micro meta (`Joined Dec 2026`)
  2. Section header / single tab bar: `Posts`
  3. Stack of user's `PostCard` items + `Pagination` (or `EmptyState`: `"No posts yet"`).
  4. Non-existent user renders clean `EmptyState` (`"User not found"`) + `"Back to Feed"` CTA.
- **Spacing:** `20px` between header card and posts feed; `16px` between post cards.
- **Interactions:** Follow/unfollow updates button and follower count immediately; clicking stats navigates cleanly to Followers/Following.
- **Desktop:** Horizontal avatar + button top row, wide profile card matching post column.
- **Tablet:** Same clean header card with slightly reduced outer padding.
- **Mobile:** Centered or left-aligned stacked header (`76px` avatar), full-width `Follow` / `Edit Profile` button, 3-column evenly distributed stats row, single-column posts below.

---

## 8. Edit Profile (`/profile/edit`)
- **Header:** Shared top bar (desktop/tablet); focused back header on mobile.
- **Sidebar:** Left Navigation only.
- **Main Content & Hierarchy (`max-width: 600px`):**
  - Elevated Settings Card (`padding: 24px` desktop / `16px` mobile):
    - Heading (`Edit Profile`) + Back link
    - Avatar Uploader row: `Avatar xl` preview + `Change Photo` secondary button + `Remove Photo` link (if photo exists)
    - `Input` (`Display Name`, 2–60 chars)
    - `Input` (`Username`, 3–30 chars, live conflict error `409`)
    - `Textarea` (`Bio`, max 200 chars + live counter)
    - Read-only `Input` (`Email` — muted, disabled with subtle note)
    - Action bar: `Cancel` + `Save Changes`
- **Spacing:** `20px` between avatar block and form; `16px` between inputs.
- **Interactions:** Immediate local avatar preview; validates MIME/size before submit; updates AuthContext immediately upon `200 OK`, shows success toast, redirects to `/profile/:newUsername`.
- **Desktop / Tablet / Mobile:** Centered `600px` card on desktop/tablet; full-width stacked form with centered avatar and full-width Save button on mobile.

---

## 9. Followers List (`/profile/:username/followers`)
- **Header:** Shared top bar + compact context header (`← Profile Name` + `@username`).
- **Sidebar:** Left Navigation only.
- **Main Content & Hierarchy (`max-width: 640px`):**
  - Container Card:
    - `Tabs`: **`Followers (N)`** (active) | `Following (N)`
    - Grouped list of `UserRow` items separated by `1px solid --color-border`
    - `Loading Skeleton` rows on initial load
    - `EmptyState` (`"No followers yet"`)
    - `Pagination` (`"Load more"`)
- **Spacing:** `0` gap inside bordered row list (hairline dividers); `12px 16px` padding per row.
- **Interactions:** Clicking avatar/name opens `/profile/:username`; Follow/Following toggles directly with immediate counter feedback (hidden on current user's own row).
- **Desktop / Tablet / Mobile:** Centered `640px` card on desktop/tablet; full-width list with single-line truncated bio and compact pill button on mobile.

---

## 10. Following List (`/profile/:username/following`)
- **Header, Sidebar, Layout & Spacing:** Identical shell and card geometry to Followers List.
- **Main Content & Hierarchy:**
  - `Tabs`: `Followers (N)` | **`Following (N)`** (active)
  - Grouped list of `UserRow` items + `Pagination` + `EmptyState` (`"Not following anyone yet"`)
- **Interactions:** Clicking `Following` toggles to `Follow` immediately without abruptly deleting the row from view (allowing effortless undo on accidental taps before leaving/refreshing).
- **Desktop / Tablet / Mobile:** Mirrors Followers List.

---

## 11. User Discovery (`/discover`)
- **Header:** Shared top bar.
- **Sidebar:** Left Navigation only.
- **Main Content & Hierarchy (`max-width: 880px`):**
  - Page Header row: `Discover People` (H1) + brief subtitle (`"Find creators and classmates to follow"`) + compact search bar shortcut (submits to `/search?q=...&type=users`)
  - Responsive Grid of `UserCard` components: `Avatar lg`, Name, `@username`, 2-line bio, follower count, full-width `Follow` / `Following` button pinned bottom
  - `Skeleton` cards during fetch; `EmptyState` (`"You're all caught up"`); `Pagination` (`"Load more"`)
- **Spacing:** `16px` grid gap on desktop/tablet; `12px` stack gap on mobile.
- **Interactions:** Direct Follow/Unfollow with immediate state toggle; click card/avatar/name to visit `/profile/:username`.
- **Desktop:** 3-column grid (drops to 2-column gracefully between `1024px–1180px` if sidebar leaves `< 720px`).
- **Tablet:** 2-column card grid.
- **Mobile:** Single-column list of compact horizontal `UserRow` cards (avoids cramped tall narrow boxes on phones).

---

## 12. Search Results (`/search?q=...`)
- **Header:** Shared top bar (search input synced with `?q=`).
- **Sidebar:** Left Navigation only.
- **Main Content & Hierarchy (`max-width: 720px`):**
  - Prominent inline Search `Input` (auto-synced with URL `?q=`, leading search icon, trailing clear `×` `IconButton`)
  - `Tabs`: `All` | `Users` | `Posts`
  - **All tab:** Compact `Users` section (up to 3–5 matching `UserRow` items + `"View all users"` tab jump) followed by `Posts` section (`PostCard` list)
  - **Users / Posts tabs:** Full paginated list of respective result type
  - Initial empty query state (`"Search by name, @username, or post keyword"`)
  - No-results `EmptyState` (`"No results found for '<query>'"`)
- **Spacing:** `16px` between search bar, tabs, and sections; `16px` between post cards.
- **Interactions:** `350ms` debounced query update (or immediate on Enter); aborts stale requests; URL query params preserved on refresh/share; live Follow/Like/Comment controls directly in results.
- **Desktop:** Centered `720px` column inside shell.
- **Tablet:** Single centered column with compact left nav.
- **Mobile:** Sticky search input under header, horizontally scrollable pill/underline tabs, full-width stacked rows and cards.

---

## 13. Not Found Page (`*`)
- **Header:** Minimal logo header (or shared header if authenticated).
- **Sidebar:** None.
- **Main Content & Hierarchy:**
  - Centered minimal container (`max-width: 440px`, vertical padding `48px`):
    - Large muted/primary `404` display figure (`--text-3xl`+)
    - Heading: `"Page not found"` (H2)
    - Short message: `"The page you're looking for doesn't exist or may have been moved."`
    - Primary `Button`: `"Back to Feed"` (authenticated) or `"Go to Login"` (guest)
- **Spacing:** `12px–16px` vertical rhythm.
- **Interactions:** Single button click navigates cleanly to valid home route.
- **Desktop / Tablet / Mobile:** Centered vertically & horizontally across all viewports.
