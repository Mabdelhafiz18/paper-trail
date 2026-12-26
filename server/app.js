import { randomUUID } from "node:crypto";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import postsRouter, { adminRouter } from "./routes/posts.js";
import authRouter from "./routes/auth.js";
import { pool } from "./db.js";

const testing = process.env.NODE_ENV === "test";
export function createApp({
  throttle = !testing,
  log = testing ? null : console.log,
} = {}) {
  const app = express();
  if (process.env.TRUST_PROXY) app.set("trust proxy", process.env.TRUST_PROXY);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use((req, res, next) => {
    const start = performance.now();
    const requestId = randomUUID();
    res.set({ "X-Request-Id": requestId, "Cache-Control": "no-store" });
    res.on("finish", () =>
      log?.(
        JSON.stringify({
          requestId,
          method: req.method,
          route: req.route?.path ?? "middleware",
          status: res.statusCode,
          durationMs: Math.round(performance.now() - start),
        }),
      ),
    );
    next();
  });
  app.get("/health/live", (_req, res) => res.sendStatus(200));
  app.get("/health/ready", async (_req, res) => {
    try {
      await pool.query("SELECT revision FROM posts LIMIT 0");
      res.sendStatus(200);
    } catch {
      res.sendStatus(503);
    }
  });
  app.use(
    cors({
      origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    }),
  );
  if (throttle) {
    const limit = (max) =>
      rateLimit({
        windowMs: 900000,
        max,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: "Too many requests. Try again later." },
      });
    app.use("/api", limit(300));
    app.use("/api/login", limit(10));
  }
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/login", authRouter);
  app.use("/api/admin/posts", adminRouter);
  app.use("/api/posts", postsRouter);
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));
  app.use((err, _req, res, _next) => {
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    res.status(status).json({
      error:
        status === 500
          ? "Internal server error"
          : status === 413
            ? "Request too large"
            : "Bad request",
      requestId: res.get("X-Request-Id"),
    });
  });
  return app;
}
export default createApp();
