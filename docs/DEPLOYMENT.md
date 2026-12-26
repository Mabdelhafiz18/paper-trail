# Deployment Guide

Paper Trail is designed to run cleanly in containerized environments and with managed PostgreSQL providers such as **Neon**.

## Database Setup (Neon PostgreSQL)

Paper Trail separates runtime queries from schema migrations using two connection strings:

| Variable                 | Purpose                         | Neon Endpoint Type      | Recommended Privileges                                                   |
| ------------------------ | ------------------------------- | ----------------------- | ------------------------------------------------------------------------ |
| `DATABASE_URL`           | Runtime Express API (`pg.Pool`) | **Pooled** (`-pooler`)  | `SELECT, INSERT, UPDATE, DELETE` on `posts` only (no DDL, no `TRUNCATE`) |
| `MIGRATION_DATABASE_URL` | Release-time `npm run migrate`  | **Direct** (non-pooled) | Schema owner / DDL privileges                                            |

Always enforce TLS verification in production:

```text
postgresql://<user>:<password>@<host>/<db>?sslmode=verify-full
```

> **Note on Neon Branching**: Neon branches copy parent branch data by default. Never run destructive test suites against a Neon branch; automated tests always spin up a disposable local PostgreSQL cluster.

## Required Environment Variables

| Variable                 | Required       | Description                                                             |
| ------------------------ | -------------- | ----------------------------------------------------------------------- |
| `DATABASE_URL`           | Yes            | Pooled PostgreSQL connection string for runtime queries                 |
| `MIGRATION_DATABASE_URL` | For migrations | Direct PostgreSQL connection string for `node migrate.js`               |
| `JWT_SECRET`             | Yes            | High-entropy random secret (`>= 32` bytes) for HS256 JWT signing        |
| `ADMIN_PASSWORD_HASH`    | Yes            | `bcrypt` hash of the admin password                                     |
| `CLIENT_ORIGIN`          | Yes            | Exact frontend origin allowed by CORS (e.g. `https://blog.example.com`) |
| `PORT`                   | No             | API listen port (default `5050`)                                        |
| `TRUST_PROXY`            | Behind proxy   | Express `trust proxy` setting (e.g. `1`) so rate limits use client IPs  |

Generate secrets safely:

```bash
# JWT_SECRET
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

# ADMIN_PASSWORD_HASH
node -e "import('bcrypt').then(b => b.hash('your-strong-password', 12)).then(console.log)"
```

## Release Sequence

1. Run database migrations before starting new API replicas:
   ```bash
   MIGRATION_DATABASE_URL="$MIGRATION_DATABASE_URL" npm run migrate --prefix server
   ```
   `migrate.js` acquires a PostgreSQL transaction advisory lock (`pg_advisory_xact_lock`), ensuring concurrent deploy jobs serialize safely.
2. Start the API container (`server/Dockerfile`).
3. Configure your platform health checks:
   - **Liveness**: `GET /health/live` (returns `200` when the Node process responds)
   - **Readiness**: `GET /health/ready` (verifies PostgreSQL connectivity and migrated `posts.revision` column; returns `503` if unavailable)
4. Serve the static frontend (`client/Dockerfile` or a static CDN) with `/api/*` proxied to the API service.

## Local Containerized Verification

```bash
cp .env.example .env
# Populate JWT_SECRET and ADMIN_PASSWORD_HASH
docker compose up --build
```
