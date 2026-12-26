import pg from "pg";
import { readdir, readFile } from "node:fs/promises";

export function connect(connectionString) {
  if (!connectionString) throw new Error("Missing PostgreSQL URL");
  const db = new pg.Pool({
    connectionString,
    max: 8,
    connectionTimeoutMillis: 10000,
    statement_timeout: 15000,
  });
  db.on("error", () =>
    console.error(JSON.stringify({ event: "idle_connection_error" })),
  );
  return db;
}
export const pool = connect(process.env.DATABASE_URL);
export default pool;

// Called only by release tooling or the disposable test harness.
export async function initSchema(existing) {
  const client = existing ?? (await pool.connect());
  const directory = new URL("./migrations/", import.meta.url);
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(19632001)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const { rows } = await client.query("SELECT name FROM schema_migrations");
    for (const name of (await readdir(directory)).sort()) {
      if (!name.endsWith(".sql") || rows.some((row) => row.name === name))
        continue;
      await client.query(await readFile(new URL(name, directory), "utf8"));
      await client.query("INSERT INTO schema_migrations(name) VALUES ($1)", [
        name,
      ]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    if (!existing) client.release();
  }
}
