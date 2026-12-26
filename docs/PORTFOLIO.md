# Portfolio Packaging & Engineering Case Study

## GitHub Repository Metadata

- **Repository Name**: `paper-trail`
- **Short Description**: Full-stack editorial engineering blog (React, TypeScript, Express, PostgreSQL) featuring concurrency-safe slug allocation, optimistic locking, SQL-ranked search, WCAG 2.1 AA accessibility, and isolated disposable-DB testing.
- **Topics**: `nodejs`, `express`, `postgresql`, `react`, `typescript`, `vite`, `full-text-search`, `optimistic-locking`, `playwright`, `accessibility`, `openapi`, `docker`, `neon-postgres`

## Resume / CV Bullet Points

- **Re-architected** a full-stack React/Express/PostgreSQL blogging platform into a modular monolith with Zod validation, versioned advisory-locked SQL migrations, and gradual TypeScript adoption at the API client boundary.
- **Eliminated concurrent write failures** (19/36 HTTP 500s → 36/36 HTTP 201s across 3×12 simultaneous bursts) by replacing check-then-insert slug logic with atomic PostgreSQL `INSERT ... ON CONFLICT DO NOTHING` and monotonic `revision` optimistic concurrency control (`409 Conflict` recovery).
- **Cut feed payload size by 99.9%** (4.24 MB → 4.0 KB) and p50 latency by 95% (37.9 ms → 1.9 ms on 1,000 articles) by introducing summary projections, `limit + 1` pagination, a partial index (`posts_public_feed`), and SQL-ranked `LIMIT 3` related-article queries verified with `EXPLAIN (ANALYZE, BUFFERS)`.
- **Removed event-loop blocking during authentication** (login event-loop delay p50: 63.7 ms → 2.1 ms) by migrating to async `bcrypt`, enforcing strict HS256 JWT claims, and adding structured JSON logging, health probes, and graceful shutdown.
- **Built a zero-risk testing pipeline** with a disposable private-socket PostgreSQL harness, 100 backend integration/security tests (91.4% line coverage), React Testing Library tests, and full-stack Playwright E2E + `axe-core` WCAG 2.1 AA audits (0 violations).

## Portfolio Case Study: Turning a CRUD Blog into a Production-Grade System

### 1. Problem & Baseline Audit

An initial engineering audit of the v1.0.0 prototype uncovered concrete production failure modes rather than cosmetic issues:

- Automated tests ran `TRUNCATE posts RESTART IDENTITY` against whatever `TEST_DATABASE_URL` was set, creating a data-loss hazard.
- Concurrent article creation with identical titles caused 500 errors due to a `SELECT`-before-`INSERT` race condition.
- `GET /api/posts` loaded every article's full Markdown body without pagination (4.24 MB on 1,000 posts), and `EditPost` fetched the entire feed to find one post.
- Related-article ranking fetched hundreds of rows into Node.js memory to select 3 items.
- `bcrypt.compareSync` blocked the Node.js event loop for ~64 ms per login.
- Accessibility audits found contrast failures in both light and dark modes, and `helmet` CSP blocked the inline theme initializer on reload.

### 2. Engineering Decisions & Trade-offs

Instead of rewriting from scratch or adding speculative infrastructure (microservices, Redis, Kubernetes, ORM), every change targeted a measured bottleneck:

- **Owned test lifecycle (ADR 0001)**: `isolated.mjs` refuses inherited DB environment variables, boots a private Unix-socket PostgreSQL cluster with a random run marker, and verifies ownership before running tests.
- **Database-enforced invariants (ADRs 0002, 0005)**: Advisory-locked SQL migrations, atomic `ON CONFLICT` slug allocation, and `WHERE id = $1 AND revision = $2` optimistic locking let PostgreSQL enforce consistency under concurrency.
- **Bounded read paths (ADR 0006)**: Summary projections, precomputed `reading_minutes`, partial index scans (`0.11 ms`), and SQL-ranked `LIMIT 3` related posts keep memory and network usage flat as the archive grows.
- **Editorial UX with real resilience**: Private drafts never leak to public search/feeds; debounced autosave never auto-publishes; `sessionStorage` recovers unsaved work after JWT expiry; `409 Conflict` preserves local edits while offering one-click reload; an external `/theme-init.js` script eliminates FOUC under strict CSP.

### 3. Verification & Proof

Every claim is backed by reproducible scripts in the repository:

- `docs/benchmarks/before.json` vs `docs/benchmarks/after.json`
- `npm run coverage --prefix server` (105 passing tests, 91.4% line coverage)
- `npm test --prefix client` (6 passing workflow tests)
- `npm run test:e2e` (full-stack Playwright E2E + `axe-core` WCAG 2.1 AA with 0 violations)
