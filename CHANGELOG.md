# Changelog

All notable changes to Paper Trail are documented in this file.

## [2.0.0] — 2026-12-26

### Added

- Disposable private-socket PostgreSQL test cluster runner (`server/scripts/isolated.mjs`) with preflight ownership checks.
- Reproducible performance benchmark suite (`server/benchmark/run.mjs`) recording HTTP latency, payload bytes, `EXPLAIN (ANALYZE, BUFFERS)`, event-loop delay, and concurrent write bursts.
- Versioned, advisory-locked SQL migrations (`server/migrations/001_posts.sql`, `002_publication.sql`) with separate `MIGRATION_DATABASE_URL` support for Neon compatibility.
- Modular `posts` backend (`schema.js`, `service.js`, `repository.js`) with Zod runtime validation.
- Paginated summary feed (`page`, `limit`, `hasMore`), explicit `sort` preservation during search, and SQL-ranked `LIMIT 3` related articles.
- Private drafts and publishing workflow (`/api/admin/posts`, `/api/admin/posts/:id`) with monotonic `revision` optimistic concurrency control (`409 Conflict`).
- Typed frontend API client (`client/src/api.ts`), race-safe `useResource` hook, `Editor` with debounced draft-only autosave, `sessionStorage` auth-expiry recovery, and `409` conflict recovery.
- Editorial UI redesign (`Fraunces` + `Source Sans 3`, WCAG 2.1 AA contrast in light and dark modes, CSP-safe `/theme-init.js`).
- 100 backend integration/security/runtime tests (91.4% line coverage), 6 React Testing Library tests, and full-stack Playwright E2E + `axe-core` accessibility suite.
- OpenAPI 3.1 specification (`docs/openapi.yaml`), Dockerfiles, `docker-compose.yml`, GitHub Actions CI, ADRs (`0001`–`0006`), deployment guide, and portfolio case study.

### Changed

- Replaced `SELECT`-then-`INSERT` slug generation with atomic `INSERT ... ON CONFLICT (slug) DO NOTHING` and bounded retries.
- Replaced blocking `bcrypt.compareSync` with asynchronous `bcrypt.compare`, reducing login event-loop delay p50 from 63.7 ms to 2.1 ms.
- Enforced strict JWT `iss`, `aud`, `sub`, and `role` claims and HS256 algorithm pinning.
- Moved schema initialization out of API runtime startup into `npm run migrate`.

## [1.0.0] — Initial Prototype

- Initial React + Express + PostgreSQL full-stack blog prototype prior to the v2.0.0 production overhaul.
