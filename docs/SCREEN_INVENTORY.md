# Postearn — Screen Inventory

> **Document Status:** Updated through Phase 17 (Responsive UI & Interface Polish)  
> **Reference Status:** ⚠️ The 18-screenshot TaskPlanet Social Page PDF reference document was **not available** in the workspace. Screen structure, component hierarchy, and responsive patterns below use the approved provisional design system (`tokens.css` + CSS Modules). Interactive Chrome visual QA remains pending (`DevToolsActivePort` unavailable).

---

## Global Layout & Navigation Architecture

### Shared Authenticated Shell
- **Desktop (`>= 1024px` — Desktop-first baseline):**
  - Fixed/sticky top navigation bar (`logo`, global search input, quick Create Post trigger, user menu/avatar dropdown, logout).
  - Three-column or centered two-column workspace layout depending on screen:
    - **Left sidebar:** Navigation links (Feed, Create Post, Discover, Search, Profile).
    - **Center main column:** Active screen content (max-width ~`640px–720px` for feed/detail reading comfort).
    - **Right sidebar (Feed & Detail views):** Suggested users to follow / quick profile card / compact guidelines (hidden or collapsed on narrower screens).
- **Tablet (`768px–1023px`):**
  - Compact top bar with search trigger/input; right sidebar collapses below or hides; left navigation narrows to icon + short label or compact horizontal bar.
- **Mobile (`< 768px`):**
  - Minimal top header (brand mark, search icon/link, avatar/logout); single-column full-width cards; fixed bottom navigation bar (Feed, Discover, Create Post, Search, Profile) for thumb-friendly access.

### Route Summary Table

| # | Screen | Planned Route | Auth Required | Presentation |
| :- | :--- | :--- | :---: | :--- |
| 1 | Login | `/login` | Public (guest only) | Dedicated page |
| 2 | Signup | `/signup` | Public (guest only) | Dedicated page |
| 3 | Social Feed | `/` (alias `/feed`) | Protected | Dedicated page |
| 4 | Create Post | `/posts/new` | Protected | Dedicated page (optional inline composer on Feed) |
| 5 | Edit Post | `/posts/:postId/edit` | Protected (Owner only) | Dedicated page (or modal from post menu) |
| 6 | Post Comments | `/posts/:postId` | Protected | Dedicated detail page (with optional feed preview/expand) |
| 7 | User Profile | `/profile/:username` | Protected | Dedicated page |
| 8 | Edit Profile | `/profile/edit` | Protected (Owner only) | Dedicated page |
| 9 | Followers List | `/profile/:username/followers` | Protected | Dedicated page (or tab/modal accessible from profile) |
| 10 | Following List | `/profile/:username/following` | Protected | Dedicated page (or tab/modal accessible from profile) |
| 11 | User Discovery | `/discover` | Protected | Dedicated page |
| 12 | Search Results | `/search?q=...` | Protected | Dedicated page |
| 13 | Not Found Page | `*` | Public | Dedicated page |

---

## Detailed Screen Specifications

### 1. Login (`/login`)
- **Purpose:** Authenticate existing users and initialize a JWT session.
- **Main Components:**
  - App brand header (Postearn logo & brief tagline)
  - Email input field
  - Password input field with show/hide visibility toggle
  - Inline validation and error alert banner (e.g., invalid credentials, server/network error)
  - Submit button with loading state ("Logging in...")
  - Link to Signup (`/signup`)
- **User Interactions:**
  - Type email and password; toggle password visibility.
  - Submit form (click button or press Enter).
  - Client-side validation runs before network request.
  - On success, store session and redirect to `/feed` (or originally requested protected route).
  - Navigate to `/signup` if user has no account.
- **Required API Data:**
  - `POST /api/auth/login` → sets HttpOnly JWT cookie; returns `{ user }` (no prior fetch needed).
- **Responsive Behaviour:**
  - **Desktop:** Split card or centered elevated card (`~420px–460px` form width) with optional minimal brand panel beside it.
  - **Tablet:** Centered single card with generous padding.
  - **Mobile:** Full-width clean layout with comfortable vertical spacing and large touch-friendly inputs/buttons (`>= 44px` height).

---

### 2. Signup (`/signup`)
- **Purpose:** Register a new Postearn user account and start an authenticated session immediately (or redirect to Login with confirmation — default: auto-login upon registration).
- **Main Components:**
  - App brand header
  - Name input field
  - Username input field (with live formatting hint, e.g., lowercase alphanumeric/underscore)
  - Email input field
  - Password input field with visibility toggle and strength/requirement hints
  - Confirm Password input field (client-side check)
  - Error alert banner (duplicate email/username, validation errors)
  - Submit button with loading state
  - Link to Login (`/login`)
- **User Interactions:**
  - Fill registration fields; see inline validation messages.
  - Submit form; handle server-side conflict messages (409 for duplicate email/username).
  - Redirect to `/feed` on success.
- **Required API Data:**
  - `POST /api/auth/register` → sets HttpOnly JWT cookie; returns `{ user }`.
- **Responsive Behaviour:**
  - **Desktop:** Centered or split card mirroring Login for visual consistency.
  - **Tablet:** Centered single card.
  - **Mobile:** Full-width scrollable form with compact spacing so submit button remains easily reachable above soft keyboards.

---

### 3. Social Feed (`/` or `/feed`)
> **Phase 13 Update:** Added `FeedToolbar` above the post list with server-side `Show` (`All posts`, `Text posts`, `Image posts`) and `Sort by` (`Newest`, `Oldest`, `Most liked`) selectors, automatic cursor reset, stale-response race guard, and contextual creation notices when active filters/sorts differ. `PostCard` retains the optimistic Heart Like/Unlike button and expandable inline `CommentsSection`. Follow/unfollow, owner post edit/delete menus, and right sidebar suggestions remain deferred.
- **Purpose:** Serve as the primary hub where authenticated users browse all users' posts, engage via likes/comments, and quickly access creation and discovery.
- **Main Components:**
  - Top/inline quick post composer prompt ("What's on your mind?" → links to `/posts/new` or expands inline)
  - Optional feed filter tabs (`All Posts` / `Following` — pending PDF review)
  - List of `PostCard` items containing:
    - Author avatar, display name, `@username`, relative timestamp
    - Follow/Unfollow button (optional quick action) and overflow menu (`Edit`, `Delete` shown **only** to post owner)
    - Post text content (with "Read more" truncation for long posts)
    - Optional post image (responsive aspect handling, click to view detail/lightbox)
    - Engagement bar: Like toggle button + live count, Comment button + count (opens `/posts/:postId`), optional Share/Copy link action
  - Loading skeleton cards (initial fetch and Render cold-start feedback)
  - Pagination control ("Load more" button or infinite scroll trigger)
  - Empty state and error/retry banner
  - Desktop right sidebar: compact current-user summary + "Who to Follow" widget (3–5 suggested users)
- **User Interactions:**
  - Switch feed tab (if enabled).
  - Toggle like/unlike with **immediate** optimistic UI update.
  - Navigate to Post Comments, Author Profile, Edit Post, or Create Post.
  - Delete own post via confirmation modal.
  - Load next page of posts.
- **Required API Data:**
  - `GET /api/posts?page=1&limit=10&filter=all` (or `following`)
  - `GET /api/users?limit=5&excludeFollowed=true` (for sidebar suggestions)
  - Mutations: `POST /api/posts/:postId/like`, `DELETE /api/posts/:postId/like`, `DELETE /api/posts/:postId`, `POST /api/users/:id/follow`, `DELETE /api/users/:id/follow`
- **Responsive Behaviour:**
  - **Desktop:** 3-column shell (nav | centered feed column | suggestions sidebar).
  - **Tablet:** 2-column or centered single feed column; suggestions panel hidden or rendered as a horizontal strip above/mid-feed.
  - **Mobile:** Single full-width edge-to-edge card stack with compact padding, bottom navigation bar, and accessible FAB or nav button for Create Post.

---

### 4. Create Post (`/posts/new`)
> **Phase 9 Implementation Note:** Reusable `PostComposer` supports text-only, image-only, and text + image posts (JPEG/PNG/WebP up to 5 MB, local preview with object-URL cleanup) integrated into `FeedPlaceholder` (`/`). Public social feed (`GET /api/posts`) is deferred to **Phase 10**.
- **Purpose:** Allow authenticated users to compose and publish a new text and/or image post.
- **Main Components:**
  - Page header with back button
  - Author preview chip (avatar + name)
  - Multi-line textarea for post text with live character counter (e.g., `0 / 1000`)
  - Image upload dropzone / file picker button
  - Image preview box with "Remove image" button
  - Client-side validation message (empty post, unsupported format, file too large)
  - Upload/publish progress indicator
  - "Cancel" and "Publish Post" buttons
- **User Interactions:**
  - Type post content.
  - Pick or drag-and-drop an image file; preview before uploading; remove or replace selection.
  - Submit post; button disables during upload to prevent double posting.
  - Navigate back to `/feed` on success (new post visible at top) or cancel with unsaved-change prompt if dirty.
- **Required API Data:**
  - `POST /api/posts` (`multipart/form-data`: `content`, optional `image`)
- **Responsive Behaviour:**
  - **Desktop:** Centered composer card (`max-width: 640px`) inside shared authenticated shell.
  - **Tablet:** Same centered card with adjusted outer margins.
  - **Mobile:** Full-height/full-width composer screen with sticky top action bar (`Cancel` / `Post`) and camera/gallery-friendly file picker.

---

### 5. Edit Post (`/posts/:postId/edit`)
> **Phase 16 Implementation Note:** Implemented as an inline editor inside `PostCard` (opened from the owner-only accessible `Post actions` menu) backed by `PATCH /api/posts/:postId`. Supports text editing while preserving existing images; image replacement is deferred.
- **Purpose:** Allow the post author to modify an existing post's text content, replace its image, or remove its existing image.
- **Main Components:**
  - Page header with back button
  - Pre-filled text composer with live character counter
  - Current image preview (if present) with options to **Replace Image** or **Remove Image**
  - New image preview (if user selected a replacement)
  - Validation & authorization error states (e.g., redirect/notice if non-owner tries accessing URL directly)
  - "Cancel" and "Save Changes" buttons with loading state
- **User Interactions:**
  - Edit text content.
  - Remove existing image or select a new image file (with client preview & validation).
  - Save changes; redirect to `/posts/:postId` or `/feed` with updated post state reflected.
  - Handle `403 Forbidden` (non-owner) or `404 Not Found` cleanly.
- **Required API Data:**
  - `GET /api/posts/:postId` (load existing post and verify ownership)
  - `PATCH /api/posts/:postId` (`multipart/form-data`: `content`, optional `image`, optional `removeImage=true`)
- **Responsive Behaviour:**
  - Mirrors Create Post across Desktop, Tablet, and Mobile.

---

### 6. Post Comments (`/posts/:postId`)
> **Phase 16 Update:** Dedicated protected `/posts/:postId` route (`PostDetailPage`) is now implemented to support shareable post links (`Share` button with Web Share API + clipboard copy fallback), complete with likes, expandable comments, and owner edit/delete.
> **Phase 12 Implementation Note:** Embedded comments are also implemented inline on `PostCard` via the expandable `CommentsSection` component (controlled by `FeedPage`). Delete is restricted strictly to the **comment author** (`403` for post owner).
- **Purpose:** Display a single post in full detail alongside its complete embedded comments thread and comment composer.
- **Main Components:**
  - Back-to-feed header
  - Full `PostCard` (full text without truncation, full image, author info, edit/delete owner menu, like toggle + count)
  - Comment count header
  - Comment composer (current user avatar, text input/textarea, character counter, submit button with in-flight disable lock)
  - Ordered list of `CommentItem` entries (commenter avatar, name, `@username`, timestamp, comment text, delete button if permitted)
  - Loading skeleton, empty comments prompt ("Be the first to comment"), and not-found/error state
- **User Interactions:**
  - Like/unlike the parent post with immediate feedback.
  - Type and submit a comment (Enter/button); UI appends comment **immediately** and clears input; button disabled while request is in flight to avoid duplicates.
  - Delete permitted comment via confirmation prompt.
  - Click author or commenter profile to visit `/profile/:username`.
- **Required API Data:**
  - `GET /api/posts/:postId`
  - `GET /api/posts/:postId/comments?page=1&limit=20` (for paginated/large embedded lists, or returned initially with post detail)
  - `POST /api/posts/:postId/comments`
  - `DELETE /api/posts/:postId/comments/:commentId`
  - `POST/DELETE /api/posts/:postId/like`
- **Responsive Behaviour:**
  - **Desktop:** Centered detail card (`max-width: 720px`) with clean separation between post content and comments thread.
  - **Tablet:** Single-column detail layout with comfortable padding.
  - **Mobile:** Full-width post view; sticky bottom comment input bar (with safe-area padding above mobile keyboard).

---

### 7. User Profile (`/profile/:username`)
> **Phase 14 Implementation Note:** Displays avatar (or default initials), name, `@username`, bio, **clickable** follower/following counts opening `FollowListModal`, joined date, `Edit Profile` button **only** on own profile, `Follow`/`Following` button **only** on other users' profiles (server-confirmed updates + duplicate-click lock), and a clean Posts placeholder. Post queries remain deferred.
- **Purpose:** Display a user's public identity, social stats, follow status, and authored posts.
- **Main Components:**
  - Profile header card:
    - Avatar image (with fallback initials)
    - Display name and `@username`
    - Bio text (or subtle placeholder if empty on own profile)
    - Stats row: **Posts** count, **Followers** count (clickable → Followers List), **Following** count (clickable → Following List)
    - Primary action button: `Edit Profile` (if viewing own profile) or `Follow` / `Following` toggle (if viewing another user)
  - Section tab/header: "Posts"
  - Paginated list of that user's `PostCard` items
  - Empty state ("No posts yet") and 404 user-not-found state
- **User Interactions:**
  - Follow/unfollow user with immediate button and follower-count update.
  - Click Followers or Following counts to open respective lists.
  - Navigate to Edit Profile (own profile).
  - Interact with user's posts (like, comment, edit/delete if own).
- **Required API Data:**
  - `GET /api/profiles/:username`
  - `GET /api/users/:id/posts?page=1&limit=10`
  - Mutations: `POST/DELETE /api/users/:id/follow`, plus post actions
- **Responsive Behaviour:**
  - **Desktop:** Wide profile header card aligned with centered posts column.
  - **Tablet:** Slightly compact header row with stacked stats if needed.
  - **Mobile:** Centered/stacked avatar, name, bio, full-width Follow/Edit Profile button, evenly spaced 3-column stats bar, single-column posts feed below.

---

### 8. Edit Profile (`/profile/edit`)
> **Phase 7 Implementation Note:** Edits `name`, `username`, and `bio` only (email is read-only; password is not editable). Profile photo upload is deferred to Phase 9.
- **Purpose:** Enable the authenticated user to update their profile information and avatar image.
- **Main Components:**
  - Page header with back button
  - Avatar preview with "Change Photo" picker and optional "Remove Photo" button
  - Name input field
  - Username input field (with format guidance and uniqueness conflict error)
  - Bio textarea with live character counter (e.g., `0 / 200`)
  - Read-only email display (or note that email cannot be changed here — out of scope for Phase 1)
  - Save / Cancel buttons with loading state and success feedback toast/banner
- **User Interactions:**
  - Select and preview a new profile image (validated for MIME type and file size).
  - Modify name, username, or bio.
  - Save changes; handle `409 Conflict` for taken username; redirect to updated `/profile/:newUsername` (updating auth context user object immediately so navbar/cards reflect new name/avatar).
- **Required API Data:**
  - `GET /api/auth/me` (or current auth context user)
  - `PATCH /api/profiles/me` (`multipart/form-data`: `name`, `username`, `bio`, optional `profileImage`, optional `removeImage=true`)
- **Responsive Behaviour:**
  - **Desktop:** Centered settings card (`max-width: 600px`).
  - **Tablet:** Centered card with standard padding.
  - **Mobile:** Full-width single-column form with centered avatar uploader at top and full-width Save button.

---

### 9. Followers List (`/profile/:username/followers`)
> **Phase 14 Implementation Note:** Implemented as an accessible modal (`FollowListModal`) opened by clicking the `Followers` count on `/profile/:username`, backed by `GET /api/users/:userId/followers?page=1&limit=10` (bounded `$slice` pagination, avatar initials fallback, profile navigation, error/retry, empty state, and `Load More`).
- **Purpose:** Display all accounts currently following the selected user.
- **Main Components:**
  - Header with back link to `/profile/:username`, profile name, and `Followers (count)` title
  - Optional switcher tabs (`Followers` | `Following`) for easy toggling
  - List of `UserRow` cards: avatar, name, `@username`, short bio snippet, Follow/Following button (hidden on the logged-in user's own row)
  - Pagination ("Load more")
  - Empty state ("No followers yet") and error state
- **User Interactions:**
  - Click any user row to visit their profile.
  - Follow/unfollow users directly from the list with immediate UI state update.
  - Switch to Following tab.
- **Required API Data:**
  - `GET /api/profiles/:username` (for header context & user `_id`)
  - `GET /api/users/:id/followers?page=1&limit=20`
  - `POST/DELETE /api/users/:id/follow`
- **Responsive Behaviour:**
  - **Desktop:** Centered card/list container (`max-width: 640px`).
  - **Tablet:** Full centered container with compact bio preview.
  - **Mobile:** Full-width rows, single-line truncated bio, compact Follow pill button aligned right.

---

### 10. Following List (`/profile/:username/following`)
> **Phase 14 Implementation Note:** Implemented as an accessible modal (`FollowListModal`) opened by clicking the `Following` count on `/profile/:username`, backed by `GET /api/users/:userId/following?page=1&limit=10`.
- **Purpose:** Display all accounts the selected user is currently following.
- **Main Components:**
  - Header with back link to `/profile/:username`, profile name, and `Following (count)` title
  - Switcher tabs (`Followers` | `Following`)
  - List of `UserRow` cards with avatar, name, `@username`, short bio snippet, Follow/Following toggle
  - Pagination ("Load more")
  - Empty state ("Not following anyone yet") and error state
- **User Interactions:**
  - Visit any listed user's profile.
  - Follow/unfollow directly (if viewing own Following list, unfollowing updates button state immediately so user can undo accidental unfollow before leaving).
  - Switch to Followers tab.
- **Required API Data:**
  - `GET /api/profiles/:username`
  - `GET /api/users/:id/following?page=1&limit=20`
  - `POST/DELETE /api/users/:id/follow`
- **Responsive Behaviour:**
  - Identical responsive rules to Followers List.

---

### 11. User Discovery (`/discover`)
- **Purpose:** Help authenticated users find new accounts to follow beyond their immediate network.
- **Main Components:**
  - Page title and brief subtitle ("Discover People")
  - Optional search bar shortcut linking/submitting to `/search`
  - Grid or list of `UserCard` components: avatar, name, `@username`, bio snippet, follower count, Follow/Following button
  - Pagination / "Load more"
  - Loading skeletons and empty state ("You're all caught up!")
- **User Interactions:**
  - Browse suggested/registered users.
  - Follow/unfollow directly with immediate feedback.
  - Click card to view `/profile/:username`.
- **Required API Data:**
  - `GET /api/users?page=1&limit=12&excludeSelf=true`
  - `POST/DELETE /api/users/:id/follow`
- **Responsive Behaviour:**
  - **Desktop:** 2-column or 3-column card grid inside main content container.
  - **Tablet:** 2-column card grid.
  - **Mobile:** Single-column list of compact horizontal user cards.

---

### 12. Search Results (`/search?q=...&tab=people|posts`)
> **Phase 15 Implementation Note:** Dedicated `/search` page linked from `FeedPage` header with explicit submit + Clear controls, `People` (default) and `Posts` tabs preserving query in URL, stale-response guard, bounded `Load More`, `UserResultCard` (with Follow/Following reusing `followService`), and reused `PostCard` (with likes & comments).
- **Purpose:** Provide unified search across users (name/username) and posts (text content).
- **Main Components:**
  - Prominent search input (synced with URL query parameter `?q=`) with clear (`×`) button
  - Filter tabs: `All` | `Users` | `Posts`
  - Matching Users section (`UserRow` cards with Follow toggle)
  - Matching Posts section (`PostCard` items with full engagement controls)
  - Loading skeletons, "Enter a search term" initial state, and "No results found for ..." empty state
  - Pagination / "Load more" per active tab
- **User Interactions:**
  - Type query (debounced or submitted via Enter); URL updates to stay shareable/refresh-safe.
  - Switch between `All`, `Users`, and `Posts` tabs.
  - Clear search input.
  - Follow users, like/comment on posts, or open profiles/posts directly.
- **Required API Data:**
  - `GET /api/search?q=<query>&type=all|users|posts&page=1&limit=10`
- **Responsive Behaviour:**
  - **Desktop:** Centered column (`max-width: 720px`) with full-width search bar and tab strip.
  - **Tablet:** Same centered layout with compact horizontal padding.
  - **Mobile:** Sticky search bar below compact header, scrollable pill tabs, full-width stacked user/post cards.

---

### 13. Not Found Page (`*`)
- **Purpose:** Gracefully handle unknown URLs or deleted/invalid resources without showing blank screens or uncaught errors.
- **Main Components:**
  - Clear `404` status visual and friendly message ("Page not found")
  - Brief guidance text
  - Primary CTA button ("Back to Feed" if authenticated, "Go to Login" if guest)
- **User Interactions:**
  - Click CTA button or browser back button to return to a valid route.
- **Required API Data:**
  - None.
- **Responsive Behaviour:**
  - Centered minimal layout cleanly scaled across Desktop, Tablet, and Mobile.

---

### 14. Direct Messages (`/messages` — Phase 25)
- **Purpose:** One-to-one direct messaging inbox and chat view between authenticated users.
- **Main Components:**
  - `ConversationList` & `ConversationItem` (avatar with fallback, display name, `@username`, last message preview, timestamp, unread count badge)
  - `ChatWindow` (other user header with profile link, mobile `← Back` button, scrollable history, `Load older messages`)
  - `MessageBubble` (right-aligned sent, left-aligned received, timestamp, read/sent indicator)
  - `MessageComposer` (2000-char counter, Enter to send / Shift+Enter newline, duplicate-submit guard, draft preservation)
- **User Interactions:**
  - Start or reuse conversation via `Message` button on another user's profile; switch threads; send messages; load older history; auto-mark incoming messages read; 5-second visibility-aware polling.
- **Required API Data:**
  - `GET/POST /api/messages/conversations`
  - `GET/POST /api/messages/conversations/:conversationId/messages`
  - `PATCH /api/messages/conversations/:conversationId/read`
  - `GET /api/messages/unread-count`
- **Responsive Behaviour:**
  - **Desktop / Tablet (`>= 768px`):** Side-by-side split view (conversation sidebar + chat window).
  - **Mobile (`< 768px`):** Single-pane navigation (list OR chat window) with `← Back` button, `16px` input font-size, and `44px` minimum touch targets.
