# Paper Trail implementation record

## 0 · Safety and baseline

- Audited all project files, registry URLs, and credential patterns to confirm zero live secrets.
- Replaced the externally selected test target with a private Unix-socket PostgreSQL cluster and random server marker (`server/scripts/isolated.mjs`). Three negative isolation tests failed before implementation and passed afterward.
- The Docker socket was inaccessible to this user in the local sandbox. Local PostgreSQL binaries supported independent validation, and Dockerfiles / `docker-compose.yml` were authored for containerized environments (not runtime-executed in this sandbox). No external database or remote publication was used.

## 1 · Engineering foundation

- Added baseline benchmarks against the local Git snapshot, ESLint (`@eslint/js`, `typescript-eslint`, `eslint-plugin-react`, `eslint-plugin-react-hooks`), and Prettier formatting checks.
- Resolved server dependency advisories (`npm audit --audit-level=high` reported 0 vulnerabilities).

## 2 · Authentication and reliability

- Implemented strict HS256 JWT claim checks (`iss`, `aud`, `sub`, `role`), startup environment validation, asynchronous `bcrypt`, `/health/live` and `/health/ready` probes, structured JSON request logging, rate limiting, and graceful shutdown.
- Verified versioned, advisory-locked SQL migrations (`001_posts.sql`, `002_publication.sql`), legacy table upgrade preservation, and migration idempotency.

## 3 · Backend modularization, concurrency, and database engineering

- Modularized posts into `server/modules/posts/{schema,service,repository}.js` with strict Zod validation (NUL byte rejection, URL/tag/pagination bounds).
- Replaced check-then-insert slug logic with atomic `INSERT ... ON CONFLICT (slug) DO NOTHING` and bounded retries; all 3×12 concurrent write bursts succeeded (36/36 HTTP 201, 0 HTTP 500).
- Added monotonic `revision` optimistic concurrency control (`409 Conflict` on stale updates/deletes).
- Separated summary projections from full articles, added `page`/`limit` pagination (`limit + 1` lookahead), partial index `posts_public_feed`, and SQL-ranked `LIMIT 3` related articles.
- Benchmark results (`docs/benchmarks/after.json`): feed payload 4.24 MB → 4.0 KB (-99.9%), feed p50 37.9 ms → 1.9 ms, `EXPLAIN ANALYZE` Index Scan 0.114 ms, related rows sent to Node 356 → 3, login event-loop delay p50 63.7 ms → 2.1 ms.
- Backend test suite: 5/5 isolation & metric tests + 100/100 Vitest tests passing, **91.41% line coverage**.

## 4 · Frontend editorial redesign, TypeScript API client, and E2E/A11y

- Migrated API boundary to TypeScript (`client/src/api.ts`) with `tsc --noEmit` passing.
- Built `Editor.jsx` supporting private drafts, debounced draft-only autosave, `sessionStorage` recovery after 401 auth expiry, `useDeferredValue` Markdown preview, and `409 Conflict` recovery without discarding local text.
- Redesigned UI with `Fraunces` + `Source Sans 3` editorial typography and WCAG 2.1 AA light/dark themes.
- E2E Playwright run uncovered a real production bug: Helmet's strict CSP blocked the inline theme init script on reload. Moved pre-paint theme init to `client/public/theme-init.js` and added `localStorage` fallback in `ThemeToggle.jsx`.
- All 6/6 client Vitest tests and 3/3 full-stack Playwright E2E tests pass with **0 `axe-core` WCAG 2.1 AA violations** across desktop/mobile and light/dark themes. Captured 5 portfolio screenshots in `docs/screenshots/`.

## 5 · DevOps, API docs, and portfolio packaging

- Added OpenAPI 3.1 spec (`docs/openapi.yaml`), `server/Dockerfile`, `client/Dockerfile`, `client/nginx.conf`, `docker-compose.yml`, `.github/workflows/ci.yml`, `.env.example`, and Neon pooled/direct `server/.env.example`.
- Added ADRs `0004`–`0006`, `ARCHITECTURE.md` (with Mermaid diagrams & ERD), `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `docs/DEPLOYMENT.md`, and `docs/PORTFOLIO.md`.
