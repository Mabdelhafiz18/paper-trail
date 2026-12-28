import "dotenv/config";
import { fileURLToPath } from "node:url";

export async function runMigrations(env = process.env) {
  if (!env.MIGRATION_DATABASE_URL) {
    throw new Error("MIGRATION_DATABASE_URL is required");
  }
  process.env.DATABASE_URL = env.MIGRATION_DATABASE_URL;
  const { pool, initSchema } = await import("./db.js");
  await initSchema();
  return pool;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pool = await runMigrations();
  try {
    console.log("Database schema is up to date");
  } finally {
    await pool.end();
  }
}
