# 0002 · Versioned SQL and bounded projections

Accepted. Use plain pg queries and transactionally applied SQL files, serialized by an advisory lock. Deploy schema changes separately through a direct connection. A Neon pooled URL can serve runtime queries. Boot-time DDL would require unnecessary privileges. PostgreSQL arrays suit a small flat tag vocabulary and exact overlap. A normalized taxonomy would earn its cost if tags acquired independent metadata.

Prefer bounded page offsets for the small editorial archive. Stable tie breakers give deterministic ordering on unchanged snapshots. Concurrent publication can shift offsets. Consider keyset pagination for large or frequently updated feeds. Keep weighted English search and measure plans before adding secondary indexes.
