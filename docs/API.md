# CodeSpace User Platform API Documentation

All protected endpoints require a Bearer JWT in the `Authorization` header:

```http
Authorization: Bearer <token>
```

Error responses use the shape:

```json
{
  "message": "Human-readable error description",
  "code": "ERROR_CODE"
}
```

---

## Authentication (`/api/auth`)

### `POST /api/auth/register`
Creates a new user account and returns a signed JWT.
- **Body**: `{ "name": "Alice", "email": "alice@example.com", "password": "password123" }` (`username` accepted as fallback for `name`; password >= 8 chars)
- **Responses**:
  - `201`: `{ "user": { "id", "name", "email", "createdAt", "updatedAt" }, "token": "..." }`
  - `400`: Validation / invalid email error
  - `409`: Email already registered

### `POST /api/auth/login`
Authenticates an existing user.
- **Body**: `{ "email": "alice@example.com", "password": "password123" }`
- **Responses**:
  - `200`: `{ "user": { ... }, "token": "..." }`
  - `400`: Validation error
  - `401`: Invalid credentials

### `POST /api/auth/logout` *(Protected)*
Revokes the current JWT `jti` in `revoked_tokens`.
- **Responses**:
  - `200`: `{ "message": "Logged out successfully." }`
  - `401`: Missing, invalid, or already revoked token

### `GET /api/auth/me` *(Protected)*
Returns the authenticated user profile (password hashes are never returned).
- **Responses**:
  - `200`: `{ "user": { "id", "name", "email", "createdAt", "updatedAt" } }`
  - `401`: Unauthorized

---

## Saved Programs (`/api/programs`) *(Protected)*

Supported languages: `c`, `cpp`, `java`, `python`, `csharp`.

### `GET /api/programs`
Lists programs owned by the authenticated user.
- **Query params**: `limit` (1–100, default 20), `offset` (>= 0, default 0), `language` (optional filter)
- **Response `200`**: `{ "programs": [...], "pagination": { "limit", "offset", "total" } }`

### `POST /api/programs`
Creates a saved program (private by default: `isPublic: false`).
- **Body**: `{ "title": "Two Sum", "language": "python", "sourceCode": "print(1)", "stdin": "", "isPublic": false }`
- **Responses**: `201 { "program": { ... } }`, `400`, `413`

### `GET /api/programs/:id`
Retrieves a single saved program owned by the authenticated user.
- **Responses**: `200 { "program": { ... } }`, `400`, `403` (not owner), `404`

### `PUT /api/programs/:id`
Updates fields (`title`, `language`, `sourceCode`, `stdin`, `isPublic`) of an owned program. Setting `isPublic: false` automatically revokes active share links.
- **Responses**: `200 { "program": { ... } }`, `400`, `403`, `404`, `413`

### `DELETE /api/programs/:id`
Deletes an owned program.
- **Responses**: `200 { "message": "Program deleted successfully." }`, `400`, `403`, `404`

---

## Execution History (`/api/history`) *(Protected)*

### `GET /api/history`
Lists execution history entries for the authenticated user, newest first.
- **Query params**: `limit` (1–100, default 20), `offset` (>= 0, default 0), `language` (optional), `programId` (optional)
- **Response `200`**: `{ "history": [...], "pagination": { "limit", "offset", "total" } }`

### `GET /api/history/:id`
Retrieves a single execution history entry owned by the authenticated user.
- **Responses**: `200 { "entry": { "id", "userId", "programId", "language", "status", "executionTimeMs", "memoryKb", "executedAt" } }`, `400`, `403`, `404`

### Compiler Integration Hook
`server/src/modules/history/history.service.ts` exports `recordExecution(input)` so the compiler module can persist execution metadata without duplicating Judge0 logic.

---

## Program Sharing

### `POST /api/programs/:id/share` *(Protected, Owner only)*
Generates a unique share link and marks the program shareable (`isPublic: true`). Any previously active share links for the program are rotated/revoked.
- **Body** *(optional)*: `{ "expiresInHours": 24 }`
- **Responses**: `201 { "share": { "shareId", "programId", "isActive", "expiresAt", "createdAt" }, "shareUrl": "/api/shared/:shareId" }`, `400`, `403`, `404`

### `DELETE /api/programs/:id/share` *(Protected, Owner only)*
Revokes active share links for `:id` and restores the program to private (`isPublic: false`).
- **Responses**: `200 { "message": "Program sharing revoked successfully." }`, `400`, `403`, `404`

### `GET /api/shared/:shareId` *(Public, Read-only)*
Fetches a read-only view of a shared program if the link exists, is active, has not expired, and the program is not marked private.
- **Responses**:
  - `200`: `{ "program": { "shareId", "programId", "title", "language", "sourceCode", "stdin", "authorName", "readOnly": true, "createdAt", "updatedAt", "expiresAt" } }`
  - `400`: Invalid share ID format
  - `403`: Program is private
  - `404`: Share link not found, revoked, or expired
