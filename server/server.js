import "dotenv/config";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import express from "express";
import { createApp } from "./app.js";
import { pool } from "./db.js";
export async function start(
  port = Number(process.env.PORT || 5050),
  host = process.env.HOST || "127.0.0.1",
) {
  await pool.query("SELECT revision FROM posts LIMIT 0");
  const app = createApp();
  const dist = fileURLToPath(new URL("../client/dist/", import.meta.url));
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get("*", (_req, res) => res.sendFile("index.html", { root: dist }));
  }
  const server = app.listen(port, host);
  await once(server, "listening");
  return server;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await start();
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => {
      server.close(() => pool.end());
      setTimeout(() => server.closeAllConnections(), 10000).unref();
    });
}
