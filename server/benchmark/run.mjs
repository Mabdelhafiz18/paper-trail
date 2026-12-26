// Fail before importing application code unless the disposable cluster verifies.
import { TEST_PASSWORD } from "../test/setup.js";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";
import { pathToFileURL, fileURLToPath } from "node:url";
import request from "supertest";
import { checkTargets, percentiles } from "./metrics.mjs";

const mode = process.argv[2] || "after";
assert.ok(["before", "after"].includes(mode), "Specify before or after");
const baseline = mode === "before";
const source = new URL("../", import.meta.url);
let dir = source;
if (baseline) {
  const ref = process.env.BASELINE_REF;
  assert.ok(ref, "Set BASELINE_REF to a Git ref when running before mode");
  const scratch = mkdtempSync(process.env.HOME + "/benchmark-");
  const archive = execFileSync("git", [
    "-C",
    fileURLToPath(new URL("../", source)),
    "archive",
    ref,
    "server",
  ]);
  execFileSync("tar", ["-xf", "-", "-C", scratch], { input: archive });
  symlinkSync(
    new URL("node_modules", source),
    scratch + "/server/node_modules",
    "dir",
  );
  dir = pathToFileURL(scratch + "/server/");
}
const { pool, initSchema } = await import(new URL("db.js", dir));
const { default: app } = await import(new URL("app.js", dir));
const server = app.listen(0, "127.0.0.1");
const api = request(server);

async function seed() {
  // Keep the values identical across the CSV to array migration.
  const columns = baseline ? "" : ", published_at, reading_minutes";
  const metadata = baseline ? "" : ", stamp, 3";
  const tags = baseline ? "array_to_string(labels, ',')" : "labels";
  await pool.query(`
    INSERT INTO posts(slug, title, body, author, excerpt, tags, created_at, updated_at ${columns})
    SELECT 'article-' || i, 'Article ' || i, repeat('sample text ', 333),
           'Demo', 'Notes from the field ' || i, ${tags}, stamp, stamp ${metadata}
    FROM (
      SELECT i, ARRAY['topic-' || i % 4, 'series-' || i % 7] AS labels,
        timestamptz '2025-01-01 UTC' + i * interval '1 minute' AS stamp
      FROM generate_series(1,1000) i
    ) fixtures
  `);
  await pool.query("ANALYZE posts");
}

async function profile(count, action) {
  const samples = [];
  const loop = monitorEventLoopDelay({ resolution: 2 });
  loop.enable();
  await delay(5);
  loop.reset();
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    await action();
    samples.push(performance.now() - start);
  }
  loop.disable();
  assert.ok(loop.count > 0, "No event-loop samples");
  const ms = (value) => Number((value / 1e6).toFixed(3));
  return {
    count,
    latencyMs: percentiles(samples),
    eventLoopDelayMs: {
      p50: ms(loop.percentile(50)),
      p95: ms(loop.percentile(95)),
      max: ms(loop.max),
    },
  };
}

async function read(path) {
  const get = () => api.get(path).expect(200);
  const query = pool.query;
  const statements = [];
  // Capture the real route SQL, bind values and rows crossing the pg boundary.
  pool.query = async function (sql, params) {
    const result = await query.call(this, sql, params);
    statements.push({ sql, params, rows: result.rowCount });
    return result;
  };
  let response;
  try {
    response = await get();
  } finally {
    pool.query = query;
  }
  const related = path.endsWith("/related");
  assert.equal(statements.length, related ? 2 : 1);
  const { sql, params, rows } = statements.at(-1);
  assert.match(sql, /^\s*SELECT\b[\s\S]+\bFROM posts\b/i);
  assert.match(
    sql,
    related
      ? /\bid\s*<>\s*\$1/
      : /ORDER BY (created_at|published_at) DESC, id DESC/i,
  );
  if (related) assert.match(sql, /tags (\|\||&&)/);
  const plan = await pool.query("EXPLAIN (ANALYZE, BUFFERS) " + sql, params);
  return {
    items: (response.body.items ?? response.body).length,
    bytes: Buffer.byteLength(response.text),
    rows,
    ...(await profile(30, get)),
    sql: sql.trim(),
    params,
    explain: plan.rows.map((row) => row["QUERY PLAN"]),
  };
}

async function burst(token, round) {
  const title = "Burst " + round;
  const statuses = {};
  const results = await Promise.all(
    Array.from({ length: 12 }, () =>
      api
        .post("/api/posts")
        .set("Authorization", "Bearer " + token)
        .send({ title, body: "Synthetic post" }),
    ),
  );
  for (const { status } of results)
    statuses[status] = (statuses[status] ?? 0) + 1;
  const {
    rows: [row],
  } = await pool.query(
    "SELECT count(DISTINCT slug)::int AS n FROM posts WHERE title=$1",
    [title],
  );
  return { statuses, distinctSlugs: row.n };
}

try {
  await once(server, "listening");
  await initSchema();
  await seed();
  const login = () =>
    api.post("/api/login").send({ password: TEST_PASSWORD }).expect(200);
  const {
    body: { token },
  } = await login();
  assert.ok(token);
  const result = {
    mode,
    node: process.version,
    postgres: (await pool.query("SHOW server_version")).rows[0].server_version,
    feed: await read("/api/posts"),
    related: await read("/api/posts/article-1/related"),
    login: await profile(20, login),
    rounds: [],
  };
  for (let i = 1; i <= 3; i++) result.rounds.push(await burst(token, i));
  console.log(JSON.stringify(result, null, 2));
  if (!baseline) checkTargets(result);
  if (process.argv.includes("--record"))
    writeFileSync(
      new URL(`../../docs/benchmarks/${mode}.json`, import.meta.url),
      JSON.stringify(result, null, 2) + "\n",
    );
} finally {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
}
