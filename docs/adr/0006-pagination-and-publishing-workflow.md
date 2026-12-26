# 0006 · Paginated summaries and private draft publishing workflow

Accepted. Returning full Markdown bodies for all posts in `GET /api/posts` produced a 4.24 MB uncompressed payload on 1,000 synthetic articles and forced `EditPost` to scan the entire feed to locate one article.

We separated summary projections from full article payloads, persisted `reading_minutes` on write, added `page`/`limit` pagination using the `limit + 1` probe technique (`hasMore` without a separate `COUNT(*)`), added `GET /api/admin/posts/:id` for direct editor lookup, and moved related-article tag overlap ranking into PostgreSQL with `LIMIT 3`.

Posts now support a `draft` -> `published` lifecycle. Private drafts receive random UUID slugs until first publication, are isolated under authenticated `/api/admin/posts` routes with `Cache-Control: private, no-store`, and are excluded from public feeds, search, tag filters, and related-article queries. Published posts cannot transition back to `draft` to preserve public URL stability.
