import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "../../server/node_modules/express/index.js";
import { createApp } from "../../server/app.js";
import { initSchema, pool } from "../../server/db.js";
import { seed } from "../../server/seed.js";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const distDir = path.join(rootDir, "client", "dist");
const clientDir = path.join(rootDir, "client");

await initSchema();
await seed();

const app = createApp({ throttle: false, log: null });
app.use(express.static(distDir));
app.get("*", (_req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});

const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

try {
  const pwBin = path.join(clientDir, "node_modules", ".bin", "playwright");
  const child = spawn(
    pwBin,
    ["test", "--config", path.join(clientDir, "playwright.config.mjs")],
    {
      cwd: clientDir,
      stdio: "inherit",
      env: {
        ...process.env,
        E2E_BASE_URL: baseUrl,
      },
    },
  );
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
} finally {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
}
