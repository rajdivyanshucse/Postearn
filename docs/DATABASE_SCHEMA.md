# Postearn — Database Schema Specification

> **Implemented in Phase 4:** Mongoose `9.13.6` (`mongodb` driver `7.9.1`).  
> **Strict Constraint:** Postearn uses **exactly two (2) MongoDB collections**: `users` and `posts`. No separate collections or models exist for comments, likes, followers, notifications, sessions, or refresh tokens.

---

## 1. Collection Overview

| Mongoose Model | Explicit Collection Name | Source File | Timestamps |
| :--- | :--- | :--- | :---: |
| `User` | `users` | `backend/src/models/User.js` | Yes (`createdAt`, `updatedAt`) |
| `Post` | `posts` | `backend/src/models/Post.js` | Yes (`createdAt`, `updatedAt`) |

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    USERS {
        ObjectId _id PK
        String name
        String username UK
        String email UK
        String password "select: false"
        Object profileImage "url, publicId (_id: false)"
        String bio
        ObjectId[] followers FK "ref: User"
        ObjectId[] following FK "ref: User"
        Date createdAt
        Date updatedAt
    }

    POSTS {
        ObjectId _id PK
        ObjectId author FK "ref: User (immutable)"
        String content "max 1000"
        Object image "url, publicId (_id: false)"
        ObjectId[] likes FK "ref: User"
        CommentSubdoc[] comments "embedded"
        Date createdAt
        Date updatedAt
    }

    USERS ||--o{ POSTS : "authors"
    USERS }o--o{ USERS : "followers / following"
    USERS }o--o{ POSTS : "likes"
    USERS ||--o{ POSTS : "embedded comment authors"
```

---

## 3. `User` Schema (`users` collection)

| Field | Type | Required | Unique | Default | Validation / Normalization |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `name` | `String` | Yes | No | — | `trim`, `minlength: 2`, `maxlength: 60` |
| `username` | `String` | Yes | Yes | — | `trim`, `lowercase`, `minlength: 3`, `maxlength: 30`, regex `/^[a-z0-9_]+$/`, reserved usernames rejected (`admin`, `api`, `discover`, `edit`, `feed`, `login`, `me`, `profile`, `search`, `settings`, `signup`) |
| `email` | `String` | Yes | Yes | — | `trim`, `lowercase`, `maxlength: 254`, email regex `/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/` |
| `password` | `String` | Yes | No | — | `minlength: 8`, `maxlength: 128`, **`select: false`** (also stripped in `toJSON` / `toObject` transforms). Not hashed in Phase 4 — hashing is handled in Phase 5/6 auth implementation. |
| `profileImage` | Subdoc (`_id: false`) | No | No | `{ url: '', publicId: '' }` | `url`: trimmed, empty or HTTPS URL (`/^^https:\/\/.+/`); `publicId`: trimmed string |
| `bio` | `String` | No | No | `''` | `trim`, `maxlength: 200` |
| `followers` | `[ObjectId]` (`ref: 'User'`) | No | No | `[]` | Rejects self-reference (`id === this._id`) |
| `following` | `[ObjectId]` (`ref: 'User'`) | No | No | `[]` | Rejects self-reference (`id === this._id`) |
| `createdAt` | `Date` | Auto | No | Auto | Mongoose `timestamps: true` |
| `updatedAt` | `Date` | Auto | No | Auto | Mongoose `timestamps: true` |

---

## 4. `Post` Schema (`posts` collection)

| Field | Type | Required | Default | Validation / Rules |
| :--- | :--- | :---: | :--- | :--- |
| `author` | `ObjectId` (`ref: 'User'`) | Yes | — | `immutable: true` |
| `content` | `String` | Conditional* | `''` | `trim`, `maxlength: 1000` |
| `image` | Subdoc (`_id: false`) | Conditional* | `{ url: '', publicId: '' }` | `url`: trimmed, empty or HTTPS URL; `publicId`: trimmed string |
| `likes` | `[ObjectId]` (`ref: 'User'`) | No | `[]` | Duplicate prevention enforced atomically via `$addToSet` / `$pull` in API layer |
| `comments` | `[commentSchema]` | No | `[]` | Embedded subdocument array inside `Post` |
| `createdAt` | `Date` | Auto | Auto | Mongoose `timestamps: true` |
| `updatedAt` | `Date` | Auto | Auto | Mongoose `timestamps: true` |

*\*Empty-post rule (`pre('validate')` hook): A post must contain non-empty trimmed `content`, a non-empty `image.url`, or both. If neither is present, validation fails with `"A post must contain text, an image, or both."`.*

### Embedded `commentSchema` (`posts.comments[]`)

| Field | Type | Required | Validation / Rules |
| :--- | :--- | :---: | :--- |
| `_id` | `ObjectId` | Auto | Generated automatically (`_id: true`) for targeted `$pull` deletion |
| `author` | `ObjectId` (`ref: 'User'`) | Yes | References `User` |
| `text` | `String` | Yes | `trim`, `minlength: 1`, `maxlength: 500` |
| `createdAt` | `Date` | Auto | Subdocument `timestamps: true` |
| `updatedAt` | `Date` | Auto | Subdocument `timestamps: true` |

---

## 5. ObjectId Relationship Summary

- **`Post.author` → `User._id`:** One-to-many post ownership.
- **`Post.likes[]` → `User._id`:** Many-to-many likes without a join collection.
- **`Post.comments[].author` → `User._id`:** Authorship of embedded comments (deleted by comment author **or** parent post owner per approved Phase 3 rule).
- **`User.followers[]` & `User.following[]` → `User._id`:** Dual-array social graph with self-reference validation at schema level (and transactional updates planned in API layer).
