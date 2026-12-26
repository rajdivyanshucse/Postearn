# Postearn — Database Requirements Specification

> **Document Status:** Draft (Phase 1 — Discovery & Requirement Analysis)  
> **Note:** No Mongoose schema files are created in Phase 1. This document defines the architectural and validation contract only.

---

## 1. Strict Collection Constraint

Postearn **must use exactly two (2) MongoDB collections** hosted on **MongoDB Atlas** and accessed through **Mongoose**:

1. **`users`** (Mongoose model: `User`)
2. **`posts`** (Mongoose model: `Post`)

**Prohibited:** No third collection may be created — no separate `comments`, `likes`, `follows`, `notifications`, `sessions`, or `refreshTokens` collections.

---

## 2. Entity-Relationship Overview

```mermaid
erDiagram
    USERS {
        ObjectId _id PK
        String name
        String username UK
        String email UK
        String password
        Object profileImage "url, publicId"
        String bio
        ObjectId[] followers FK "refs USERS._id"
        ObjectId[] following FK "refs USERS._id"
        Date createdAt
        Date updatedAt
    }

    POSTS {
        ObjectId _id PK
        ObjectId author FK "refs USERS._id"
        String content
        Object image "url, publicId"
        ObjectId[] likes FK "refs USERS._id"
        EmbeddedDoc[] comments "_id, author(FK), text, createdAt, updatedAt"
        Date createdAt
        Date updatedAt
    }

    USERS ||--o{ POSTS : "authors"
    USERS }o--o{ USERS : "followers / following"
    USERS }o--o{ POSTS : "likes"
    USERS ||--o{ POSTS : "authors embedded comments"
```

---

## 3. Collection 1: `users`

### Field Specification

| Field | BSON / Mongoose Type | Required | Default | Unique | Validation Rules | Notes / Reference |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| `_id` | `ObjectId` | Auto | Generated | Yes (PK) | Valid MongoDB ObjectId | Primary key |
| `name` | `String` | Yes | — | No | Trimmed; min `2` chars; max `60` chars; non-empty | Display name |
| `username` | `String` | Yes | — | Yes | Trimmed; lowercased before save; min `3` chars; max `30` chars; regex `^[a-z0-9_]+$`; disallow reserved route words (`edit`, `me`, `settings`, `admin`) | Used in profile URLs (`/profile/:username`) |
| `email` | `String` | Yes | — | Yes | Trimmed; lowercased before save; max `254` chars; valid email regex | Used for authentication |
| `password` | `String` | Yes | — | No | Raw password min `8` chars, max `72` chars (bcrypt input cap) validated prior to hashing; stored as bcrypt hash (`>= 10` salt rounds) | Marked `select: false` so it is excluded from queries by default; never returned in responses |
| `profileImage` | `Object` (`{ url, publicId }`) | No | `{ url: "", publicId: "" }` (or `null`) | No | If `url` present: valid HTTPS Cloudinary URL; `publicId`: string identifier for replacement/deletion | Stores Cloudinary reference only, never binary data |
| `bio` | `String` | No | `""` | No | Trimmed; max `200` chars | Short user biography |
| `followers` | `[ObjectId]` | No | `[]` | No | Elements must be valid `ObjectId`; no self-reference; no duplicates (enforced via `$addToSet`) | `ref: 'User'` — users following this user |
| `following` | `[ObjectId]` | No | `[]` | No | Elements must be valid `ObjectId`; no self-reference; no duplicates (enforced via `$addToSet`) | `ref: 'User'` — users this user follows |
| `createdAt` | `Date` | Auto | Now | No | Managed by Mongoose `timestamps: true` | Account creation timestamp |
| `updatedAt` | `Date` | Auto | Now | No | Managed by Mongoose `timestamps: true` | Last profile/follow update timestamp |

### Constraints & Normalization
- `email` and `username` are stored **lowercased and trimmed**, guaranteeing case-insensitive uniqueness via unique indexes (`unique: true`).
- Duplicate key errors (`E11000`) must be mapped to `409 Conflict` with clear field-specific messages (`email` vs `username`).
- API serializers / `.select()` projections must **always omit `password`** and omit raw internal `publicId` unless needed by the client (preferred: return only `profileImage: { url }` or `profileImageUrl` in public responses).

### Planned Indexes (`users`)

| Index | Keys | Options | Purpose |
| :--- | :--- | :--- | :--- |
| Primary | `{ _id: 1 }` | Default | Fast user lookup by ID |
| Email Unique | `{ email: 1 }` | `unique: true` | Fast login lookup & duplicate-email prevention |
| Username Unique | `{ username: 1 }` | `unique: true` | Profile lookup (`/profile/:username`) & duplicate-username prevention |
| Discovery Sort | `{ createdAt: -1 }` | Standard | Paginated newest users discovery |
| Search Support | `{ name: "text", username: "text" }` **or** prefix/regex strategy | See Search Note below | User search by name or username |

---

## 4. Collection 2: `posts`

### Field Specification

| Field | BSON / Mongoose Type | Required | Default | Unique | Validation Rules | Notes / Reference |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| `_id` | `ObjectId` | Auto | Generated | Yes (PK) | Valid MongoDB ObjectId | Primary key |
| `author` | `ObjectId` | Yes | — | No | Valid `ObjectId` referencing an existing `User` | `ref: 'User'`; immutable after creation |
| `content` | `String` | Conditional* | `""` | No | Trimmed; max `1000` chars; **approved rule: a post must contain text, an image, or both (neither may be empty simultaneously)** | Main post text body |
| `image` | `Object` (`{ url, publicId }`) | Conditional* | `{ url: "", publicId: "" }` (or `null`) | No | Single image per post; uploaded file validated for allowed MIME types (`image/jpeg`, `image/png`, `image/webp`) and max `5 MB` before Cloudinary upload; `url` must be valid HTTPS URL | Cloudinary asset metadata only |
| `likes` | `[ObjectId]` | No | `[]` | No | Valid `ObjectId` elements; duplicates prevented atomically with `$addToSet` / `$pull` | `ref: 'User'` — users who liked the post |
| `comments` | `[CommentSubdoc]` | No | `[]` | No | Embedded subdocument array (see structure below) | Embedded directly inside `Post` |
| `createdAt` | `Date` | Auto | Now | No | Managed by Mongoose `timestamps: true` | Feed chronological sorting |
| `updatedAt` | `Date` | Auto | Now | No | Managed by Mongoose `timestamps: true` | Updated on edits |

*\*Conditional requirement: A post document fails validation (`400 Bad Request`) if both trimmed `content` is empty and no `image.url` is attached.*

### Embedded Subdocument: `posts.comments[]`

| Field | BSON / Mongoose Type | Required | Default | Validation Rules | Notes / Reference |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `_id` | `ObjectId` | Auto | Generated | Valid MongoDB ObjectId | Enables deleting a specific comment cleanly via `$pull: { comments: { _id: commentId } }` |
| `author` | `ObjectId` | Yes | — | Valid `ObjectId` | `ref: 'User'` — populated with `{ _id, name, username, profileImage }` on read |
| `text` | `String` | Yes | — | Trimmed; min `1` char; max `500` chars | Comment body |
| `createdAt` | `Date` | Auto | Now | Managed by subdocument `timestamps: true` | Comment timestamp |
| `updatedAt` | `Date` | Auto | Now | Managed by subdocument `timestamps: true` | Useful if comment editing is later approved |

### Planned Indexes (`posts`)

| Index | Keys | Options | Purpose |
| :--- | :--- | :--- | :--- |
| Primary | `{ _id: 1 }` | Default | Single post lookup, like, comment, edit, delete |
| Global Feed | `{ createdAt: -1 }` | Standard | Fast newest-first public feed pagination |
| Author / Following Feed | `{ author: 1, createdAt: -1 }` | Compound | Fast user profile posts & `Following` feed (`author: { $in: following }`) |
| Post Search | `{ content: "text" }` **or** escaped case-insensitive `$regex` | See Search Note below | Searching posts by keyword |

---

## 5. Relationship Summary

| Relationship | Cardinality | Implementation | Integrity Strategy |
| :--- | :--- | :--- | :--- |
| User → Posts (`author`) | One-to-Many | `Post.author` (`ObjectId` ref `User`) | Verified on create from authenticated JWT `req.user.id`; populated on read |
| User ↔ User (`followers` / `following`) | Many-to-Many | Dual `ObjectId[]` arrays on `users` | Self-follow blocked; atomic `$addToSet` / `$pull` executed inside a MongoDB transaction (Atlas replica set supports transactions) |
| User ↔ Post (`likes`) | Many-to-Many | `Post.likes` (`ObjectId[]` ref `User`) | Atomic `$addToSet` (like) and `$pull` (unlike) prevent duplicate likes under concurrency |
| User → Embedded Comments | One-to-Many (embedded) | `Post.comments[].author` (`ObjectId` ref `User`) | Appended via `$push`; deleted via `$pull` matching `_id` and owner authorization |

---

## 6. Design Trade-offs & Search Notes

### Two-Collection Trade-offs (Acknowledged Risks)
1. **16 MB Document Limit:** Embedding `comments` and `likes` inside `posts` (and `followers`/`following` inside `users`) works very efficiently at internship/demo/medium scale, but unbounded arrays could eventually grow large. Mitigations: max comment length (`500` chars), paginated comment projection (`$slice`) on reads, and count fields derived cleanly without transferring unnecessary data on list views.
2. **Dual-Write Consistency for Follow/Unfollow:** Updating both `currentUser.following` and `targetUser.followers` touches two documents in `users`. Using a **Mongoose session transaction** (supported on MongoDB Atlas M0+ replica sets) prevents partial updates if one write fails.
3. **Partial-Word Search (`$text` vs `$regex`):** MongoDB `$text` indexes perform fast word-stem matching but **do not** match partial substrings (e.g., searching `"divy"` won't match `"divyanshu"`). For user name/username search, an **escaped case-insensitive prefix/substring `$regex`** (or Atlas Search if later desired) provides better UX at small-to-medium scale while protecting against ReDoS by escaping regex metacharacters and capping query length.
4. **Cloudinary Consistency:** Because MongoDB and Cloudinary cannot share a single ACID transaction, operations follow compensating cleanup:
   - Upload succeeds + DB save fails → best-effort `cloudinary.uploader.destroy(publicId)`.
   - Post/avatar deleted or replaced + DB update succeeds → best-effort destroy of old `publicId`.
   - Any rare orphaned asset can be ignored or cleaned periodically without corrupting database integrity.
5. **Derived Counts:** `likesCount`, `commentsCount`, `followersCount`, `followingCount`, and `postsCount` are computed on query/serialization rather than stored redundantly (minimizes counter drift; `$size` / aggregation can optimize if needed).
6. **Account Deletion:** Not in Phase 1 scope. If added later, it would require cascading deletion of the user's posts, removing their ID from other users' `followers`/`following` and `posts.likes`, and handling their embedded comments.
