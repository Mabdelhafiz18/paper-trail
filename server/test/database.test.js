import { test, expect, afterAll } from "vitest";
import { pool, initSchema } from "../db.js";
afterAll(() => pool.end());
test("migrations serialize, preserve legacy data and enforce publication state", async () => {
  const client = await pool.connect();
  try {
    await client.query("CREATE SCHEMA legacy");
    await client.query("SET search_path=legacy");
    await client.query(
      "CREATE TABLE posts(id int generated always as identity primary key, title text, slug text unique, author text, excerpt text, body text,tags text, created_at timestamptz default now(),updated_at timestamptz default now())",
    );
    await client.query(
      "INSERT INTO posts(title,slug,body,tags) VALUES ('Title','test','content','node,sql')",
    );
    await initSchema(client);
    await initSchema(client);
    const {
      rows: [post],
    } = await client.query("SELECT * FROM posts");
    expect(post.tags).toEqual(["node", "sql"]);
    expect(post.published_at).toEqual(post.created_at);
    expect(post.revision).toBe(1);
    await expect(
      client.query("UPDATE posts SET status='draft'"),
    ).rejects.toMatchObject({ code: "23514" });
  } finally {
    await client.query("RESET search_path");
    client.release();
  }
});
