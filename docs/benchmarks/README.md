# Paper Trail API benchmarks

## Recorded comparison

The [baseline](before.json) and [revised implementation](after.json) include SQL, bind values, PostgreSQL plans, HTTP response sizes, p50/p95 latencies, event-loop timing and individual write rounds. Both ran locally on Node 22.23.1 and PostgreSQL 18.3.

| Observation                                  |          Before |           After |
| -------------------------------------------- | --------------: | --------------: |
| Successful creates per burst of 12           |       6 / 5 / 6 |    12 / 12 / 12 |
| HTTP 500 responses during 36 creates         |              19 |               0 |
| Feed bytes                                   |       4,235,573 |           4,010 |
| Feed rows read by Node                       |           1,000 |              13 |
| Feed latency p50 / p95 (ms)                  | 37.937 / 54.786 |   1.876 / 4.017 |
| Related candidate rows read by Node          |             356 |               3 |
| Related latency p50 / p95 (ms)               |   3.628 / 4.656 |   2.640 / 3.328 |
| Login latency p50 / p95 (ms)                 | 63.635 / 68.444 | 46.790 / 47.921 |
| Event-loop delay during login p50 / p95 (ms) | 63.668 / 68.616 |   2.095 / 2.302 |

**Feed.** The earlier endpoint returned every article body. The revised endpoint returns the first 12 summaries and reads one extra row to determine whether another page exists. PostgreSQL switched from a sequential scan and sort to an index scan on `posts_public_feed` with a limit. Shared buffer hits fell from 167 to 5. This measures the cost of loading the initial page rather than exporting the full corpus.

**Related.** Both endpoints display three recommendations. The database now ranks the 356 matching candidates internally and returns only three summaries using a top-N sort. For these common tags PostgreSQL still scanned all 1,000 rows. The instrumented plan took 6.153 ms compared with 1.422 ms previously. Moving the ranking into SQL reduced transport and application work while increasing work in the database. Reassess the plan at higher volumes with selective and common tags before adding another index. A single instrumented query timing and the distribution of uninstrumented HTTP requests are separate observations.

**Authentication.** Password checks switched from synchronous bcryptjs 3.0.3 to asynchronous native bcrypt 6.0.0 at the same cost factor of 10. The serial login workload measures how long the loop waits during verification. Concurrent authentication capacity and worker-pool saturation remain unmeasured.

## Reproduce locally

Use a Linux shell as a non-root user with Node 22.23.1, PostgreSQL 18.3 binaries on PATH, Git and tar. The baseline needs the original commit in local history. Run from the repository root, in a shell without database environment variables.

```sh
cd server
npm ci
node --test benchmark/metrics.test.mjs
node scripts/isolated.mjs benchmark/run.mjs before
node scripts/isolated.mjs benchmark/run.mjs after
```

Each command that exercises the API creates its own disposable local PostgreSQL cluster. The runner and benchmark verify the private socket and database identity before schema setup. No external database URL is accepted. `before.json` was captured against the v1.0.0 prototype before the v2.0.0 overhaul; both versions ran with the same locked dependency tree (Express 4.22.3, pg 8.23.1, Supertest 7.2.2, and the password libraries listed above). To re-run the current benchmark, execute `npm run benchmark --prefix server -- after`.

The commands print observations. The equivalent package script is `npm run benchmark -- after` or `npm run benchmark -- before`. Append `--record` to a benchmark command only to refresh the corresponding JSON file. Format the JSON with the root formatting tool before committing. The baseline may print expected duplicate-key errors from its original error handler. After the changes, any unexpected read or login status, failed write, missing distinct slug, oversized page or incorrect related row count fails the run.

## Workload

- Seed 1,000 synthetic articles with 3,996 ASCII body bytes each, one-minute publication intervals and deterministic tags drawn from four topics and seven series. Run PostgreSQL ANALYZE before measurement.
- Request the default feed and related posts for article-1. On the first request, observe row counts at the pg boundary, capture SQL and parameters, and replay the final read with EXPLAIN (ANALYZE, BUFFERS). The related result excludes the separate one-row lookup of the source post. PostgreSQL may visit more rows than it sends to Node.
- Reuse one loopback HTTP server for 30 sequential Supertest requests per read endpoint and 20 serial logins after one initial authentication. Record uncompressed response bytes and nearest-rank p50 and p95 elapsed milliseconds, including serialization, loopback HTTP and client-side JSON parsing.
- Measure the benchmark process with monitorEventLoopDelay at 2 ms resolution, resetting the histogram after 5 ms of warmup and stopping immediately after each workload. Both the app and test client share this process. Small samples and the resolution floor make these indicative measurements.
- Launch three bursts of 12 simultaneous authenticated writes. Each burst uses a new shared title. Count statuses and distinct slugs persisted for that title. All three bursts must yield 12 successes each. Test mode bypasses rate limits.

The readings represent one local run under workstation load. Hardware, scheduling, PostgreSQL statistics and dependency versions can affect timings. Neither hosted-network latency nor sustained throughput was measured. The size limit is 100,000 bytes for the default page on these fixtures. It does not cover every legal combination of field sizes or page limits.
