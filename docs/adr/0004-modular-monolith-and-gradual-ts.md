# 0004 · Modular monolith with gradual TypeScript adoption

Accepted. Paper Trail is a single-deployment blogging platform with two bounded domains (`auth` and `posts`). Splitting into microservices or introducing an ORM would add operational and abstraction overhead without solving a real scaling bottleneck.

Instead, the backend uses a modular monolith structure: routes handle HTTP parsing and status codes, `modules/posts/schema.js` enforces runtime contracts with Zod, `modules/posts/service.js` owns domain rules (slug allocation, workflow transitions, revision checks), and `modules/posts/repository.js` encapsulates parameterized PostgreSQL SQL.

TypeScript is adopted gradually starting at the highest-leverage contract boundary: `client/src/api.ts` with `tsc --noEmit` enforced in CI. This eliminates API payload drift between server and client without stalling reliability and database fixes behind a big-bang rewrite.
