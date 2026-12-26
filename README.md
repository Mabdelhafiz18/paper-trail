# Paper Trail

A full-stack editorial engineering blog built with **React, Vite, Node.js, Express, and PostgreSQL** (with gradual TypeScript adoption at the API client boundary). Engineered for predictable concurrency, bounded database queries, accessible reading ergonomics, and reproducible isolated testing.

![Paper Trail — Light Mode](docs/screenshots/home-light.png)

## Highlights

- **Concurrency-safe publishing**: Atomic PostgreSQL `INSERT ... ON CONFLICT DO NOTHING` slug allocation with bounded retries (12/12 concurrent writes succeed across repeated bursts) and monotonic `revision` optimistic locking (`409 Conflict` recovery).
- **Bounded, indexed queries**: Paginated article summaries (`page`/`limit` with `limit + 1` lookahead), partial index feed scans (`posts_public_feed`), weighted PostgreSQL full-text search (`tsvector` + GIN), and SQL-ranked related articles (`LIMIT 3`).
- **Private draft workflow**: Isolated `/api/admin/posts` endpoints (`Cache-Control: private, no-store`), debounced draft-only autosave, `sessionStorage` recovery after expired sessions, and irreversible draft-to-published URL stability.
- **Non-blocking authentication**: Async `bcrypt` password verification with strict HS256 JWT claim enforcement (`iss`, `aud`, `admin: true`), Helmet security headers, and route-specific rate limiting.
- **Editorial UI & WCAG 2.1 AA accessibility**: Fraunces + Source Sans 3 typography, warm light and dark themes with CSP-safe pre-paint initialization, `useDeferredValue` Markdown preview, and **0 axe-core violations** across desktop and mobile viewports.
- **Zero-risk isolated testing**: Automated test runner refuses inherited `DATABASE_URL` / `PG*` variables and provisions a private Unix-socket PostgreSQL cluster with a verified run marker.

## Measured Performance (Before vs. After)

Benchmarked locally on Node.js `v22.23.1` and PostgreSQL `18.3` against 1,000 synthetic 4 KB articles ([methodology and raw JSON](docs/benchmarks/README.md)):

| Metric                                                    |                v1.0.0 Baseline |                 v2.0.0 Current |           Change |
| --------------------------------------------------------- | -----------------------------: | -----------------------------: | ---------------: |
| `GET /api/posts` uncompressed payload                     |      4,235,573 bytes (4.24 MB) |           4,010 bytes (4.0 KB) |       **-99.9%** |
| `GET /api/posts` latency (p50 / p95)                      |              37.9 ms / 54.8 ms |                1.9 ms / 4.0 ms |     **-95% p50** |
| `GET /api/posts` PostgreSQL execution (`EXPLAIN ANALYZE`) | 6.54 ms (Seq Scan, 1,000 rows) |  0.11 ms (Index Scan, 13 rows) |         **-98%** |
| `GET /api/posts/:slug/related` rows sent to Node          |           356 rows (up to 999) |      3 rows (`LIMIT 3` in SQL) | **Bounded to 3** |
| `POST /api/login` event-loop delay (p50 / max)            |              63.7 ms / 69.2 ms |                2.1 ms / 2.8 ms |     **-97% p50** |
| Concurrent `POST /api/posts` (3 bursts × 12 same-title)   | 17/36 HTTP 201, 19/36 HTTP 500 | **36/36 HTTP 201, 0 HTTP 500** | **100% success** |

## Screenshots

| Dark Mode                                    | Article Reader                                      | Editorial Composer                           |
| -------------------------------------------- | --------------------------------------------------- | -------------------------------------------- |
| ![Dark mode](docs/screenshots/home-dark.png) | ![Article view](docs/screenshots/article-light.png) | ![Editor](docs/screenshots/editor-light.png) |

## Quick Start

### Option 1: Docker Compose (Recommended)

```bash
cp .env.example .env
# Set ADMIN_PASSWORD_HASH and JWT_SECRET in .env
docker compose up --build
```

- Frontend: `http://localhost:8080`
- API: `http://localhost:5050` (health: `/health/live`, `/health/ready`)

### Option 2: Local Node.js + PostgreSQL

Requires Node.js `>= 22.14` and PostgreSQL.

```bash
# 1. Install dependencies
npm install
npm install --prefix server
npm install --prefix client

# 2. Configure environment
cp server/.env.example server/.env
# Fill in DATABASE_URL, MIGRATION_DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD_HASH

# 3. Run migrations and optional demo seed
npm run migrate --prefix server
npm run seed --prefix server

# 4. Start API and Vite dev server in separate terminals
npm run dev --prefix server
npm run dev --prefix client
```

## Verification & Test Suites

All backend integration, benchmark, and full-stack E2E tests run inside a disposable private-socket PostgreSQL cluster and refuse inherited database environment variables:

```bash
npm run lint                       # ESLint across server and client
npm run format:check               # Prettier formatting verification
npm run typecheck --prefix client  # TypeScript check on client/src/api.ts
npm test --prefix server           # 5 isolation/metric tests + 100 API/DB/security tests
npm run coverage --prefix server   # V8 coverage (91.4% line coverage)
npm test --prefix client           # 6 React Testing Library component/workflow tests
npm run test:e2e                   # Full-stack Playwright E2E + axe-core WCAG 2.1 AA audit
npm run benchmark --prefix server  # Reproducible HTTP, EXPLAIN ANALYZE, and concurrency suite
```

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — System design, request flow, PostgreSQL ERD, and indexing strategy
- [docs/openapi.yaml](docs/openapi.yaml) — OpenAPI 3.1 REST API specification
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Production deployment guide (Neon PostgreSQL + Docker)
- [docs/adr/](docs/adr/) — Architecture Decision Records (`0001`–`0006`)
- [docs/benchmarks/README.md](docs/benchmarks/README.md) — Benchmark methodology and before/after JSON artifacts
- [docs/PORTFOLIO.md](docs/PORTFOLIO.md) — Case study, CV bullet points, and GitHub metadata
- [SECURITY.md](SECURITY.md) — Security controls and vulnerability reporting
- [CONTRIBUTING.md](CONTRIBUTING.md) — Development workflow and PR checklist
- [CHANGELOG.md](CHANGELOG.md) — Release history

## License

All rights reserved. No open-source license is granted; this repository is published for portfolio and technical review. Third-party dependencies and bundled fonts remain subject to their respective licenses.
