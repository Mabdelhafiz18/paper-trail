# Contributing to Paper Trail

Thank you for your interest in contributing. Keep changes focused, well-tested, and aligned with the project's architecture.

## Development Workflow

1. Install dependencies:
   ```bash
   npm install
   npm install --prefix server
   npm install --prefix client
   ```
2. Follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `perf:`, `test:`, `docs:`, `chore:`).
3. Keep each logical change in its own reviewable commit.

## Running Quality Checks

All checks run locally without touching any external or production database. The test runner refuses inherited `DATABASE_URL`, `TEST_DATABASE_URL`, or `PG*` variables and creates a disposable private-socket PostgreSQL cluster automatically.

```bash
npm run lint
npm run format:check
npm run typecheck --prefix client
npm test --prefix server
npm run coverage --prefix server
npm test --prefix client
npm run test:e2e
```

## Pull Request Checklist

- [ ] New behavior is covered by unit, integration, or E2E tests.
- [ ] Schema changes are added as forward-only SQL files in `server/migrations/`.
- [ ] API contract changes are reflected in `docs/openapi.yaml` and `client/src/api.ts`.
- [ ] `npm run lint`, `npm run format:check`, `npm test`, and `npm run test:e2e` pass locally.
- [ ] No secrets, `.env` files, or real user data are committed.
