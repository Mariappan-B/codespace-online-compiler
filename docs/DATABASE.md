# CodeSpace MySQL Database Documentation

## Overview

CodeSpace uses MySQL 8+ with `InnoDB` and `utf8mb4_unicode_ci` collation. Schema changes are managed via versioned SQL files in `server/src/database/migrations/` and tracked in `schema_migrations`.

## Entity Relationship Summary

- `users` 1 ── * `programs` (a user owns zero or more saved programs; deleting a user cascades to their programs)
- `users` 1 ── * `execution_history` (a user has zero or more execution records)
- `programs` 1 ── * `execution_history` (optional `program_id` FK with `ON DELETE SET NULL` so unsaved runs or runs of deleted programs keep history)
- `programs` 1 ── * `shared_programs` (a program can have share links; deleting a program cascades to its share records)
- `users` 1 ── * `revoked_tokens` (tracks logged-out JWT `jti` identifiers until token expiry)

## Tables

### 1. `users`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | `PRIMARY KEY AUTO_INCREMENT` | User ID |
| `name` | `VARCHAR(100)` | `NOT NULL` | Display name |
| `email` | `VARCHAR(255)` | `NOT NULL UNIQUE (uq_users_email)` | Lowercased email |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | bcrypt hash (never returned by API) |
| `created_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Update timestamp |

### 2. `programs`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | `PRIMARY KEY AUTO_INCREMENT` | Program ID |
| `user_id` | `BIGINT UNSIGNED` | `NOT NULL`, FK -> `users(id) ON DELETE CASCADE` | Owner user ID |
| `title` | `VARCHAR(150)` | `NOT NULL` | Program title |
| `language` | `VARCHAR(32)` | `NOT NULL` | Language ID (`c`, `cpp`, `java`, `python`, `csharp`) |
| `source_code` | `MEDIUMTEXT` | `NOT NULL` | Saved source code |
| `stdin` | `TEXT` | `NULL` | Saved standard input |
| `is_public` | `TINYINT(1)` | `NOT NULL DEFAULT 0` | `0` = private (default), `1` = shareable |
| `created_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Update timestamp |

Indexes: `idx_programs_user_updated (user_id, updated_at)`, `idx_programs_language (language)`

### 3. `execution_history`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | `PRIMARY KEY AUTO_INCREMENT` | History ID |
| `user_id` | `BIGINT UNSIGNED` | `NOT NULL`, FK -> `users(id) ON DELETE CASCADE` | Executing user |
| `program_id` | `BIGINT UNSIGNED` | `NULL`, FK -> `programs(id) ON DELETE SET NULL` | Nullable for unsaved runs |
| `language` | `VARCHAR(32)` | `NOT NULL` | Language ID |
| `status` | `VARCHAR(64)` | `NOT NULL` | Execution status |
| `execution_time_ms` | `DECIMAL(10, 3)` | `NULL` | Execution duration in ms |
| `memory_kb` | `INT UNSIGNED` | `NULL` | Peak memory in KB |
| `executed_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Execution timestamp |

Indexes: `idx_execution_history_user_executed (user_id, executed_at)`, `idx_execution_history_program_id (program_id)`

### 4. `shared_programs`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | `PRIMARY KEY AUTO_INCREMENT` | Share row ID |
| `program_id` | `BIGINT UNSIGNED` | `NOT NULL`, FK -> `programs(id) ON DELETE CASCADE` | Target program |
| `share_id` | `VARCHAR(32)` | `NOT NULL UNIQUE (uq_shared_programs_share_id)` | URL-safe random token |
| `created_by` | `BIGINT UNSIGNED` | `NOT NULL`, FK -> `users(id) ON DELETE CASCADE` | Owner who created the link |
| `is_active` | `TINYINT(1)` | `NOT NULL DEFAULT 1` | `0` when revoked |
| `expires_at` | `TIMESTAMP` | `NULL DEFAULT NULL` | Optional expiration |
| `revoked_at` | `TIMESTAMP` | `NULL DEFAULT NULL` | Revocation timestamp |
| `created_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | Update timestamp |

Indexes: `idx_shared_programs_program_active (program_id, is_active)`

### 5. `revoked_tokens`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `jti` | `VARCHAR(64)` | `PRIMARY KEY` | JWT unique token ID |
| `user_id` | `BIGINT UNSIGNED` | `NOT NULL`, FK -> `users(id) ON DELETE CASCADE` | Token owner |
| `expires_at` | `DATETIME` | `NOT NULL` | Token expiration for cleanup |
| `revoked_at` | `TIMESTAMP` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Logout timestamp |

Indexes: `idx_revoked_tokens_expires_at (expires_at)`

## Migrations

1. Configure `server/.env` from `server/.env.example` (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`).
2. Run all pending migrations:

```bash
npm run migrate -w server
```

The runner automatically creates the database if it does not exist, ensures `schema_migrations` exists, and executes every unapplied `.sql` file in `server/src/database/migrations/` in lexical order.
