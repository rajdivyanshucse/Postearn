# Postearn — Database Indexes

> All indexes are defined sparingly in `backend/src/models/User.js` and `backend/src/models/Post.js` to accelerate documented query patterns without adding unnecessary write overhead.

---

## 1. `users` Collection Indexes

| Index Key | Options | Defined Via | Supported Query Pattern |
| :--- | :--- | :--- | :--- |
| `{ _id: 1 }` | Primary (default) | MongoDB default | `findById`, follow/unfollow lookups, population |
| `{ email: 1 }` | `unique: true` | `email` field option | Login lookup (`POST /api/auth/login`) and duplicate-email enforcement (`409`) |
| `{ username: 1 }` | `unique: true` | `username` field option | Profile route lookup (`GET /api/profiles/:username`) and duplicate-username enforcement (`409`) |
| `{ createdAt: -1 }` | Standard | `userSchema.index({ createdAt: -1 })` | Paginated newest-first User Discovery (`GET /api/users`) |

---

## 2. `posts` Collection Indexes

| Index Key | Options | Defined Via | Supported Query Pattern |
| :--- | :--- | :--- | :--- |
| `{ _id: 1 }` | Primary (default) | MongoDB default | Post detail, edit, delete, like/unlike, comment mutations |
| `{ createdAt: -1, _id: -1 }` | Compound | `postSchema.index({ createdAt: -1, _id: -1 })` | Global chronological feed cursor pagination (`GET /api/posts`) with deterministic `_id` tie-breaker (replaces single-field `{ createdAt: -1 }`, zero extra write cost) |
| `{ author: 1, createdAt: -1 }` | Compound | `postSchema.index({ author: 1, createdAt: -1 })` | User profile posts (`GET /api/users/:id/posts`) and `Following` feed (`author: { $in: following }`). Also covers single-field `{ author: 1 }` lookups via MongoDB's left-prefix rule. |

---

## 3. Indexes Intentionally Omitted (Write-Cost Hygiene)

- **Separate `{ author: 1 }` on `posts`:** Redundant because `{ author: 1, createdAt: -1 }` already satisfies `{ author: 1 }` queries.
- **Indexes on `followers`, `following`, `likes`, or `comments`:** Multikey indexes on large/frequently updated arrays increase write amplification and are unnecessary for documented access patterns.
- **MongoDB `$text` index:** Not added because `$text` fails partial-word matching (e.g., `"divy"` won't match `"divyanshu"`); search strategy uses escaped case-insensitive regex with bounded length (re-evaluated only if scale warrants Atlas Search).
- **Live Index Verification Note:** Unique and compound index *definitions* are verified by unit tests (`npm test`). Physical index creation on MongoDB Atlas should be verified once `MONGODB_URI` is configured in `backend/.env` (`await User.syncIndexes(); await Post.syncIndexes();` or Mongoose auto-index in development).
