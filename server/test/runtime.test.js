import { test, expect, afterAll } from "vitest";
import { initSchema, pool } from "../db.js";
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
test("serves a real API with a readiness probe and drains", async () => {
  const server = await start(0, "127.0.0.1");
  try {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + "/health/ready",
    );
    expect(res.status).toBe(200);
  } finally {
    await new Promise((done) => server.close(done));
  }
});
