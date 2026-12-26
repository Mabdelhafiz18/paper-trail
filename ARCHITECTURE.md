# Architecture

Paper Trail is a full-stack editorial blogging platform structured as a **modular monolith** with a React + Vite frontend, an Express REST API, and PostgreSQL for persistence and full-text search.

## System Overview

```mermaid
flowchart LR
    Browser["Browser (React + Vite SPA)"]
    Nginx["Reverse Proxy / Nginx"]
    API["Express API (Modular Monolith)"]
    PG[("PostgreSQL / Neon")]

    Browser -->|"HTTPS / JSON + Bearer JWT"| Nginx
    Nginx -->|"Static assets"| Browser
    Nginx -->|"/api/* & /health/*"| API
    API -->|"Parameterized SQL (pg.Pool)"| PG
```

## Backend Layering

The Express server separates HTTP transport, runtime validation, domain logic, and SQL persistence without unnecessary controller indirection:

```text
server/
├── app.js                 # Express app factory, Helmet/CSP, CORS, rate limits, request logging, health probes
├── server.js              # Runtime entrypoint, startup env validation, graceful SIGTERM/SIGINT drain
├── auth.js                # Async bcrypt verification, HS256 JWT signing & strict admin claim verification
├── db.js                  # pg.Pool connection factory + advisory-locked SQL migration runner
├── migrate.js             # Release-time migration CLI (uses MIGRATION_DATABASE_URL)
├── seed.js                # Idempotent demo dataset seeder
├── migrations/            # Versioned SQL migrations (001_posts.sql, 002_publication.sql)
├── routes/
│   ├── auth.js            # POST /api/login
│   └── posts.js           # Public /api/posts and authenticated /api/admin/posts HTTP handlers
├── modules/posts/
│   ├── schema.js          # Zod runtime validation schemas (NUL guards, tag/URL/pagination bounds)
│   ├── service.js         # Business rules: slug allocation, workflow transitions, optimistic locking
│   └── repository.js      # Parameterized PostgreSQL queries (summaries, FTS, SQL-ranked related posts)
├── scripts/isolated.mjs   # Disposable private-socket PostgreSQL test cluster runner
└── benchmark/run.mjs      # Reproducible HTTP, EXPLAIN ANALYZE, event-loop delay, and concurrency benchmarks
```

### Request Flow

```mermaid
sequenceDiagram
    participant C as Client (api.ts)
    participant R as Express Route
    participant Z as Zod Schema
    participant S as Posts Service
    participant DB as PostgreSQL

    C->>R: PUT /api/posts/3 (Bearer JWT + revision)
    R->>Z: replace.parse(req.body)
    Z-->>R: Validated payload
    R->>S: updatePost(id, payload)
    S->>DB: SELECT status, slug, revision WHERE id = $1
    S->>DB: UPDATE posts SET ..., revision = revision + 1 WHERE id = $1 AND revision = $2
    alt Revision matches
        DB-->>S: Updated row (revision + 1)
        S-->>C: 200 OK (Article)
    else Stale revision
        DB-->>S: 0 rows
        S-->>C: 409 Conflict (preserves client edits)
    end
```

## Database Schema (ERD)

```mermaid
erDiagram
    SCHEMA_MIGRATIONS {
        text name PK
        timestamptz applied_at
    }

    POSTS {
        serial id PK
        text slug UK
        text title
        text excerpt
        text body
        text_array tags
        text author
        text cover_url
        text status "draft | published"
        integer revision "monotonic >= 1"
        integer reading_minutes "precomputed >= 1"
        timestamptz created_at
        timestamptz updated_at
        timestamptz published_at "NULL for drafts"
        tsvector search "generated stored (A:title, B:excerpt, C:body)"
    }
```

### Key Indexes

- `posts_slug_key` (`UNIQUE (slug)`): enforces URL uniqueness atomically at the database level.
- `posts_public_feed` (`(published_at DESC, id DESC) WHERE status = 'published'`): partial index serving the default public feed via an Index Scan (0.114 ms on 1,000 rows).
- `posts_search_idx` (`GIN (search)`): accelerates weighted full-text search across title, excerpt, and body.
- Tag filtering (`tags @> ARRAY[$1]`) and SQL-ranked related articles (`tags && $2::text[] ... LIMIT 3`) currently scan `posts` without a dedicated GIN index on `tags`; at 1,000 rows, the related query runs in 6.15 ms and sends only 3 rows to Node.js. A GIN index on `tags` is the planned next optimization if archive size grows beyond tens of thousands of posts.

## Frontend Architecture

- **Typed API Boundary** ([client/src/api.ts](client/src/api.ts)): single source of truth for request/response types, bearer token state, and automatic session cleanup on `401 Unauthorized`.
- **Race-Safe Data Fetching** ([client/src/hooks/useResource.js](client/src/hooks/useResource.js)): cancels superseded requests via `AbortController` and prevents stale route data from flashing during fast navigation.
- **Editorial Editor** ([client/src/pages/Editor.jsx](client/src/pages/Editor.jsx)): supports private drafts, debounced draft-only autosave (never auto-publishes), `sessionStorage` draft recovery after expired auth, `useDeferredValue` live Markdown preview, and `409 Conflict` recovery without discarding local text.
- **CSP-Safe Theming** ([client/public/theme-init.js](client/public/theme-init.js)): initializes light/dark mode before first paint using an external script compatible with strict Helmet CSP (`script-src 'self'`).

## Architecture Decision Records

Detailed trade-offs and rejected alternatives are recorded in [docs/adr/](docs/adr/):

- [0001 · Own the test database lifecycle](docs/adr/0001-isolated-tests.md)
- [0002 · PostgreSQL migrations and Neon compatibility](docs/adr/0002-postgres.md)
- [0003 · Single-admin JWT authentication and async bcrypt](docs/adr/0003-auth.md)
- [0004 · Modular monolith with gradual TypeScript adoption](docs/adr/0004-modular-monolith-and-gradual-ts.md)
- [0005 · Concurrency-safe slug allocation and optimistic locking](docs/adr/0005-slug-concurrency-and-optimistic-locking.md)
- [0006 · Paginated summaries and private draft publishing workflow](docs/adr/0006-pagination-and-publishing-workflow.md)
