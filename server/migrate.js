import "dotenv/config";
if (!process.env.MIGRATION_DATABASE_URL)
  throw new Error("MIGRATION_DATABASE_URL is required");
process.env.DATABASE_URL = process.env.MIGRATION_DATABASE_URL;
const { pool, initSchema } = await import("./db.js");
try {
  await initSchema();
  console.log("Database schema is up to date");
} finally {
  await pool.end();
}
