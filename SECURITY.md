# Security Policy

## Security Controls

Paper Trail implements defense-in-depth controls for a single-admin publishing platform:

- **Authentication**: Passwords are verified asynchronously using `bcrypt` (preventing event-loop blocking). Admin tokens are HS256 JWTs with explicit `iss`, `aud`, and `admin: true` claim checks and algorithm pinning.
- **Database Safety**: All SQL queries are parameterized via `pg`. Runtime connections are separated from migration connections (`DATABASE_URL` vs `MIGRATION_DATABASE_URL`) so production app roles do not require DDL or `TRUNCATE` privileges.
- **Test Isolation**: Automated tests refuse inherited database environment variables and initialize a disposable, Unix-socket-only PostgreSQL cluster with a verified run marker before executing destructive test resets.
- **Input Validation**: All API inputs (params, query strings, bodies) are strictly validated at runtime with Zod, rejecting unknown keys, NUL bytes, oversized payloads (`100kb` JSON limit), invalid URLs (non-HTTP/HTTPS or credentialed URLs), and malformed tags.
- **HTTP Hardening**: Helmet security headers (including CSP compatible with external scripts), CORS origin restriction, `Cache-Control: no-store` on API responses (`private, no-store` on admin endpoints), and rate limiting on `/api` (300/15m) and `/api/login` (10/15m).
- **XSS Prevention**: Markdown is rendered via `react-markdown` with `skipHtml` enabled; raw HTML is never injected into the DOM.

## Reporting a Vulnerability

Do not open a public GitHub issue for security vulnerabilities. Report suspected vulnerabilities privately to the repository maintainer with reproduction steps and impact details.
