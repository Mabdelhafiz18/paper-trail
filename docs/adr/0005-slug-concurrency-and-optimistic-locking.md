# 0005 · Concurrency-safe slug allocation and optimistic locking

Accepted. The original implementation performed a `SELECT` check to find an available slug before `INSERT`, causing HTTP 500 unique-constraint failures under simultaneous requests with the same title (19/36 failed across three 12-request bursts in the baseline benchmark).

We moved uniqueness enforcement to PostgreSQL using atomic `INSERT ... ON CONFLICT (slug) DO NOTHING RETURNING ...` (and catching `23505` on `posts_slug_key` during draft-to-published transitions) with a bounded candidate sequence (`base`, `base-2`, `base-3`, `base-<uuid>`). All three 12-request concurrent bursts now succeed 12/12 with 12 distinct slugs.

To prevent silent lost updates across browser tabs, every post carries a monotonic `revision` integer. `PUT /api/posts/:id` and `DELETE /api/posts/:id?revision=N` require the caller's revision and apply it atomically in the `WHERE id = $1 AND revision = $2` predicate. Stale writes return HTTP `409 Conflict` while the editor preserves unsaved local text and offers a one-click reload.
