import pg from "pg";
const { DATABASE_URL, TEST_DATABASE_URL, PAPER_RUN } = process.env;
if (
  !PAPER_RUN ||
  DATABASE_URL !== TEST_DATABASE_URL ||
  !DATABASE_URL?.startsWith(
    "postgresql://runner@localhost:5432/paper_test?host=%2Ftmp%2Fpaper-trail-",
  )
) {
  throw new Error("Use npm test with the disposable database runner");
}
const check = new pg.Client({ connectionString: DATABASE_URL });
if (!/^\/tmp\/paper-trail-[a-zA-Z0-9]{6}$/.test(check.host))
  throw new Error("Unexpected database socket");
await check.connect();
try {
  const {
    rows: [{ safe }],
  } = await check.query(
    `SELECT current_setting('paper.run') = $1
 AND current_user='runner' AND current_database()='paper_test' AND inet_server_addr() IS NULL AS safe`,
    [PAPER_RUN],
  );
  if (!safe) throw new Error("Wrong database identity");
} finally {
  await check.end();
}
export const TEST_PASSWORD = "test-password";
