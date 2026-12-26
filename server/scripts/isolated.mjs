// The runner owns the cluster. Callers cannot supply a connection string.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import bcrypt from "bcryptjs";
import pg from "pg";

if (
  Object.keys(process.env).some((k) =>
    /^(?:PG[A-Z_]+|(?:TEST_|MIGRATION_)?DATABASE_URL)$/.test(k),
  )
) {
  throw new Error(
    "Refusing inherited database configuration. Unset database variables first.",
  );
}
const root = mkdtempSync("/tmp/paper-trail-");
const env = { PATH: process.env.PATH, HOME: root, LANG: "C", TZ: "UTC" };
const marker = randomUUID();
const data = root + "/data";
const run = (cmd, ...args) =>
  execFileSync(cmd, args, { env, stdio: ["ignore", "pipe", "inherit"] });
const url =
  "postgresql://runner@localhost:5432/paper_test?host=" +
  encodeURIComponent(root);
let started = false;
try {
  run(
    "initdb",
    "-D",
    data,
    "-U",
    "bootstrap",
    "-A",
    "trust",
    "-E",
    "UTF8",
    "--locale=C",
  );
  run(
    "pg_ctl",
    "-D",
    data,
    "-o",
    "-h '' -p 5432 -k " + root + " -c paper.run=" + marker,
    "-l",
    root + "/postgres.log",
    "-w",
    "start",
  );
  started = true;
  const admin = new pg.Client({
    user: "bootstrap",
    host: root,
    port: 5432,
    database: "postgres",
  });
  await admin.connect();
  try {
    await admin.query(
      "CREATE ROLE runner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE",
    );
    await admin.query("CREATE DATABASE paper_test OWNER runner");
  } finally {
    await admin.end();
  }
  const check = new pg.Client({ connectionString: url });
  if (check.host !== root) throw new Error("Unexpected socket");
  await check.connect();
  try {
    const {
      rows: [row],
    } = await check.query(
      `SELECT current_setting('paper.run') = $1
      AND current_database()='paper_test' AND current_user='runner'
      AND current_setting('is_superuser')='off' AND inet_server_addr() IS NULL
      AND current_setting('listen_addresses')='' AND to_regclass('public.posts') IS NULL AS safe`,
      [marker],
    );
    if (!row.safe) throw new Error("Isolation preflight failed");
  } finally {
    await check.end();
  }
  console.log("Verified disposable PostgreSQL on a private socket.");
  const [entry, ...args] = process.argv.slice(2);
  const child = spawn(process.execPath, [entry, ...args], {
    stdio: "inherit",
    env: {
      ...env,
      NODE_ENV: "test",
      DATABASE_URL: url,
      TEST_DATABASE_URL: url,
      PAPER_RUN: marker,
      JWT_SECRET: randomUUID(),
      ADMIN_PASSWORD_HASH: bcrypt.hashSync("test-password", 10),
      DOTENV_CONFIG_PATH: "/dev/null",
      PLAYWRIGHT_BROWSERS_PATH:
        process.env.PLAYWRIGHT_BROWSERS_PATH ||
        process.env.HOME + "/.cache/ms-playwright",
      ...(process.env.CHROME_PATH && { CHROME_PATH: process.env.CHROME_PATH }),
      ...(process.env.CAPTURE_SCREENSHOTS && {
        CAPTURE_SCREENSHOTS: process.env.CAPTURE_SCREENSHOTS,
      }),
    },
  });
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => child.kill(signal));
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
} finally {
  if (started) run("pg_ctl", "-D", data, "-m", "fast", "-w", "stop");
  rmSync(root, { recursive: true, force: true });
}
