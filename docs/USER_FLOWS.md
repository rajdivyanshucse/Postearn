# Postearn — User Flows

> **Document Status:** Draft (Phase 1 — Discovery & Requirement Analysis)  
> All flows honor the fixed stack (React + Vite, Express + Node, MongoDB Atlas with `users` and `posts` collections only, JWT + `bcrypt`, Cloudinary).

---

## 1. Registration and Login Flow

Users create an account on `/signup` or authenticate on `/login`. Passwords are always hashed with `bcrypt` on registration and compared using `bcrypt.compare` on login. Successful auth returns a signed JWT and sanitized user profile object.

```mermaid
flowchart TD
    A["Visitor opens /signup or /login"] --> B{"Choose action"}
    B -->|"Register"| C["Fill name, username, email, password"]
    C --> D{"Client validation passes?"}
    D -->|"No"| E["Show inline field errors"]
    E --> C
    D -->|"Yes"| F["POST /api/auth/register"]
    F --> G{"Email and username unique?"}
    G -->|"No (409)"| H["Show duplicate account error"]
    H --> C
    G -->|"Yes (201)"| I["Hash password with bcrypt, save User, sign JWT"]

    B -->|"Login"| J["Fill email and password"]
    J --> K{"Client validation passes?"}
    K -->|"No"| L["Show inline field errors"]
    L --> J
    K -->|"Yes"| M["POST /api/auth/login"]
    M --> N{"User found and bcrypt matches?"}
    N -->|"No (401)"| O["Show generic Invalid credentials error"]
    O --> J
    N -->|"Yes (200)"| I

    I --> P["Store JWT & set AuthContext user"]
    P --> Q["Navigate to /feed"]
```

---

## 2. Authentication and Session Flow

On app boot and every protected API request, the app validates the user's JWT. Invalid or expired tokens clear client session state and redirect cleanly to `/login`.

> **Approved Auth Strategy (Phase 3):** JWT is stored strictly in an **HttpOnly cookie** (`Secure` in production, credentialed Axios requests with `withCredentials: true`, explicit CORS origin, CSRF/Origin validation, and same-origin `/api` proxy in production). JWTs are **never** stored in `localStorage` or `sessionStorage`. See [AUTHENTICATION_ARCHITECTURE.md](./AUTHENTICATION_ARCHITECTURE.md).

```mermaid
sequenceDiagram
    actor User
    participant FE as React Frontend
    participant API as Express Auth Middleware
    participant DB as MongoDB (users)

    User->>FE: Opens protected route (/feed)
    FE->>API: GET /api/auth/me (browser sends HttpOnly cookie automatically)
    API->>API: Read & verify JWT from HttpOnly cookie
    alt Cookie missing, invalid, or expired
        API-->>FE: 401 Unauthorized (AUTH_REQUIRED / TOKEN_EXPIRED / INVALID_TOKEN)
        FE->>FE: Clear in-memory AuthContext state
        FE-->>User: Redirect to /login with "Session expired" notice
    else Token valid
        API->>DB: findById(decoded.userId).select("-password")
        alt User missing (deleted/not found)
            API-->>FE: 401 Unauthorized (clears cookie)
            FE->>FE: Clear AuthContext & redirect to /login
        else User found
            API-->>FE: 200 OK (sanitized user)
            FE-->>User: Render protected screen
        end
    end

    Note over User,FE: Logout Flow
    User->>FE: Clicks Logout
    FE->>API: POST /api/auth/logout (withCredentials + Origin check)
    API-->>FE: 200 OK (Set-Cookie clears HttpOnly auth cookie)
    FE->>FE: Clear in-memory AuthContext state
    FE-->>User: Redirect to /login
```

---

## 3. Create Post Flow

Authenticated users compose text, attach an optional image, or combine both. Submitting an empty post (blank whitespace text and no image) is blocked on both frontend and backend.

```mermaid
flowchart TD
    A["Authenticated user opens /posts/new"] --> B["Enter text and/or select image"]
    B --> C{"Has trimmed text OR image?"}
    C -->|"No"| D["Disable Submit / Show empty post error"]
    D --> B
    C -->|"Yes"| E{"If image selected: valid MIME & <= 5 MB?"}
    E -->|"No"| F["Show invalid image error"]
    F --> B
    E -->|"Yes"| G["Disable Submit & show uploading state"]
    G --> H["POST /api/posts (multipart/form-data)"]
    H --> I{"Server validation & auth OK?"}
    I -->|"No (400/401/413/415)"| J["Show error alert, keep form values"]
    J --> B
    I -->|"Yes"| K{"Image attached?"}
    K -->|"Yes"| L["Upload image to Cloudinary -> { url, publicId }"]
    L --> M["Insert Post document in MongoDB (posts)"]
    K -->|"No"| M
    M --> N{"DB save succeeded?"}
    N -->|"No"| O["Cleanup Cloudinary asset if uploaded; return 500/503"]
    O --> J
    N -->|"Yes (201)"| P["Prepend created post to feed state & redirect to /feed"]
```

---

## 4. Image Upload Flow

Used by Create Post, Edit Post, and Edit Profile. Images are never stored in MongoDB directly; only Cloudinary URLs and `publicId` values are persisted.

```mermaid
sequenceDiagram
    actor User
    participant FE as React Client
    participant API as Express + Multer
    participant Cloud as Cloudinary
    participant DB as MongoDB Atlas

    User->>FE: Selects image file
    FE->>FE: Validate extension, MIME, size (<= 5 MB)
    FE-->>User: Show local image preview (Object URL)
    User->>FE: Submits form
    FE->>API: Send multipart/form-data with image & JWT
    API->>API: Verify JWT & Multer MIME/size limits
    alt Invalid type or oversized
        API-->>FE: 400 / 413 / 415 error
        FE-->>User: Display validation error
    else Valid image buffer
        API->>Cloud: Upload image stream to folder (postearn/posts or postearn/avatars)
        alt Cloudinary failure
            Cloud-->>API: Upload error
            API-->>FE: 502 / 500 Image upload failed
            FE-->>User: Display retryable error
        else Upload succeeded
            Cloud-->>API: { secure_url, public_id }
            API->>DB: Save document with image: { url, publicId }
            alt DB write fails
                DB-->>API: Error
                API->>Cloud: Best-effort destroy(public_id)
                API-->>FE: 500 / 503 Error
            else DB write succeeds
                DB-->>API: Saved document
                API-->>FE: 200 / 201 with Cloudinary URL
                FE-->>User: Render uploaded image immediately
            end
        end
    end
```

---

## 5. Public Feed Flow

The feed is **public to all authenticated users** (showing posts across the platform, newest first, with optional filter for Following).

```mermaid
flowchart TD
    A["Authenticated user visits /feed"] --> B["Render loading skeletons"]
    B --> C["GET /api/posts?page=1&limit=10&filter=all"]
    C --> D{"Response status"}
    D -->|"401"| E["Clear session & redirect to /login"]
    D -->|"500 / 503 / Network error"| F["Show error state with Retry button"]
    D -->|"200 OK"| G{"Any posts returned?"}
    G -->|"No"| H["Show Empty Feed state + Create Post CTA"]
    G -->|"Yes"| I["Render PostCards with author info, like count, comment count, hasLiked"]
    I --> J{"More pages available?"}
    J -->|"Yes"| K["User clicks Load More / scrolls near bottom"]
    K --> L["GET /api/posts?page=next&limit=10 (append results, deduplicate by _id)"]
    L --> I
    J -->|"No"| M["Show 'You're all caught up' footer"]
```

---

## 6. Like and Unlike Flow

Like toggles use **atomic MongoDB array operations** (`$addToSet` for like, `$pull` for unlike) to prevent duplicate likes even under concurrent requests, paired with **immediate optimistic UI updates** and rollback on failure.

```mermaid
sequenceDiagram
    actor User
    participant FE as React PostCard
    participant API as Express API
    participant DB as MongoDB (posts)

    User->>FE: Clicks Like / Unlike button
    FE->>FE: Immediately toggle hasLiked & adjust likesCount (+/- 1)
    Note over FE: Disable double-click spam while request is pending (optional guard)
    alt Liking
        FE->>API: POST /api/posts/:postId/like
        API->>DB: updateOne({ _id }, { $addToSet: { likes: userId } })
    else Unliking
        FE->>API: DELETE /api/posts/:postId/like
        API->>DB: updateOne({ _id }, { $pull: { likes: userId } })
    end
    alt Request succeeds (200)
        DB-->>API: Updated likes array
        API-->>FE: 200 OK { postId, likesCount, hasLiked }
        FE->>FE: Reconcile state with authoritative server count
    else Request fails (401/404/500/503)
        API-->>FE: Error response
        FE->>FE: Rollback hasLiked & likesCount to previous state
        FE-->>User: Show brief error toast
    end
```

---

## 7. Comment Flow

Comments are **embedded subdocuments** inside the `Post` document. Rapid duplicate clicks are prevented by disabling submit while in flight and keeping a short idempotency/debounce guard.

```mermaid
flowchart TD
    A["User opens /posts/:postId"] --> B["Type comment text"]
    B --> C{"Trimmed text non-empty & <= 500 chars?"}
    C -->|"No"| D["Keep Submit disabled / show error"]
    D --> B
    C -->|"Yes"| E{"Submission already in flight?"}
    E -->|"Yes"| F["Ignore duplicate click"]
    E -->|"No"| G["Lock submit button & insert optimistic pending comment"]
    G --> H["POST /api/posts/:postId/comments"]
    H --> I{"Server result"}
    I -->|"201 Created"| J["Replace temp comment with saved subdocument; update commentCount; clear input; unlock button"]
    I -->|"400 / 401 / 404 / 409 / 500"| K["Remove optimistic comment; restore input text; show error toast; unlock button"]
```

---

## 8. Edit and Delete Post Flow

Both editing and deleting strictly enforce **post ownership** (`post.author === req.user.id`). Non-owners receive `403 Forbidden`.

```mermaid
flowchart TD
    A["Owner opens post menu (⋮)"] --> B{"Action selected"}

    B -->|"Edit"| C["Open /posts/:postId/edit"]
    C --> D["Modify text, replace image, or remove image"]
    D --> E{"Valid (text or image remains)?"}
    E -->|"No"| F["Show validation error"]
    F --> D
    E -->|"Yes"| G["PATCH /api/posts/:postId"]
    G --> H{"JWT valid & author === req.user.id?"}
    H -->|"No (401/403)"| I["Show Unauthorized / Forbidden error"]
    H -->|"Yes (200)"| J["Upload new image (if any), update Post, delete old Cloudinary image (best-effort)"]
    J --> K["Update UI state & navigate to post/feed"]

    B -->|"Delete"| L["Show confirmation modal"]
    L --> M{"User confirms?"}
    M -->|"No"| N["Close modal (no change)"]
    M -->|"Yes"| O["DELETE /api/posts/:postId"]
    O --> P{"JWT valid & author === req.user.id?"}
    P -->|"No (401/403)"| I
    P -->|"Yes (200)"| Q["Delete Post doc; destroy Cloudinary image if present (best-effort)"]
    Q --> R["Remove post from local feed/profile state & redirect if on detail page"]
```

---

## 9. Follow and Unfollow Flow

Follow relationships are stored bidirectionally in the `users` collection (`currentUser.following` and `targetUser.followers`) using atomic `$addToSet` / `$pull` operations (ideally inside a MongoDB multi-document transaction on Atlas replica set).

```mermaid
sequenceDiagram
    actor User
    participant FE as React UI
    participant API as Express API
    participant DB as MongoDB (users)

    User->>FE: Clicks Follow / Following on target user
    FE->>FE: Guard against self-follow
    FE->>FE: Optimistically toggle isFollowing & followerCount (+/- 1)
    alt Following
        FE->>API: POST /api/users/:id/follow
        API->>DB: Session/Transaction: $addToSet targetId to me.following & meId to target.followers
    else Unfollowing
        FE->>API: DELETE /api/users/:id/follow
        API->>DB: Session/Transaction: $pull targetId from me.following & meId from target.followers
    end
    alt Success (200)
        API-->>FE: 200 OK { isFollowing, followersCount, followingCount }
        FE->>FE: Reconcile button & counters
    else Error (400 self-follow / 404 user missing / 500)
        API-->>FE: Error response
        FE->>FE: Rollback optimistic state
        FE-->>User: Show error toast
    end
```

---

## 10. Search Flow

Users can search from the top navigation bar or directly on `/search?q=...`. Queries are debounced (`~350ms`) and persisted in the URL query string for shareability and refresh persistence.

```mermaid
flowchart TD
    A["User types query in search bar"] --> B["Debounce 350ms (or immediate on Enter)"]
    B --> C{"Trimmed query empty?"}
    C -->|"Yes"| D["Clear results / show prompt state"]
    C -->|"No"| E["Update URL to /search?q=<query>&type=<tab>"]
    E --> F["Cancel previous in-flight request (AbortController)"]
    F --> G["GET /api/search?q=<query>&type=all|users|posts&page=1"]
    G --> H{"Response status"}
    H -->|"200 OK with matches"| I["Render Users and/or Posts sections + pagination"]
    H -->|"200 OK empty arrays"| J["Show 'No results found for <query>' state"]
    H -->|"400 / 500 / 503"| K["Show error banner with Retry"]
    I --> L{"User switches tab (All / Users / Posts)"}
    L --> G
```
