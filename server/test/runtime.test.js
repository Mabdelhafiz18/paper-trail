import { test, expect, afterAll } from "vitest";
import { initSchema, pool } from "../db.js";
import { runMigrations } from "../migrate.js";
import { seed } from "../seed.js";
import { start } from "../server.js";

afterAll(() => pool.end());

test("explicit seed is idempotent and preserves article edits", async () => {
  await initSchema();
  await seed();
  await pool.query("UPDATE posts SET title='Edited' WHERE slug='two-writers'");
  await seed();
  const result = await pool.query(
    "SELECT * FROM posts WHERE slug='two-writers'",
  );
  expect(result.rows).toHaveLength(1);
  expect(result.rows[0].title).toBe("Edited");
});

test("migration runner requires MIGRATION_DATABASE_URL and applies schema", async () => {
  await expect(runMigrations({})).rejects.toThrow(
    "MIGRATION_DATABASE_URL is required",
  );
  await runMigrations({ MIGRATION_DATABASE_URL: process.env.DATABASE_URL });
});

test("serves a real API with a readiness probe and drains", async () => {
  const server = await start(0, "127.0.0.1");
  try {
    const base = "http://127.0.0.1:" + server.address().port;
    const ready = await fetch(base + "/health/ready");
    expect(ready.status).toBe(200);
    const home = await fetch(base + "/");
    expect(home.status).toBe(200);
  } finally {
    await new Promise((done) => server.close(done));
  }
});
