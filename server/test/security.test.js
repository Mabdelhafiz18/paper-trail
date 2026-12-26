import { test, expect, afterAll, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { createApp } from "../app.js";
import { pool, initSchema } from "../db.js";
import { TEST_PASSWORD } from "./setup.js";
afterAll(() => pool.end());
const app = createApp();
test("simultaneous migrations run once", async () => {
  await Promise.all([initSchema(), initSchema()]);
  expect(
    (await pool.query("select * from schema_migrations")).rows,
  ).toHaveLength(2);
});
test("checks health and DB readiness", async () => {
  await request(app).get("/health/live").expect(200);
  await request(app).get("/health/ready").expect(200);
  vi.spyOn(pool, "query").mockRejectedValueOnce(new Error("offline"));
  await request(app).get("/health/ready").expect(503);
  vi.restoreAllMocks();
});
test("handles bad JSON, large bodies and missing routes", async () => {
  await request(app).post("/api/login").type("json").send("{").expect(400);
  await request(app)
    .post("/api/login")
    .send({ password: "x".repeat(110000) })
    .expect(413);
  await request(app).get("/api/none").expect(404);
  await request(app)
    .post("/api/login")
    .send({ password: "x".repeat(73) })
    .expect(400);
});
test.each([
  [false, 60],
  [true, -1],
  [true, null],
])("rejects invalid admin and lifetime %s %s", async (admin, expiresIn) => {
  const token = jwt.sign({ admin }, process.env.JWT_SECRET, {
    issuer: "paper-trail",
    audience: "editor",
    ...(expiresIn && { expiresIn }),
  });
  await request(app)
    .post("/api/posts")
    .set("Authorization", "Bearer " + token)
    .send({})
    .expect(401);
});
test("bounds attempts and omits login data from logs", async () => {
  const log = vi.fn();
  const limited = createApp({ throttle: true, log });
  for (let i = 0; i < 10; i++)
    await request(limited).post("/api/login").send({}).expect(400);
  const res = await request(limited)
    .post("/api/login")
    .send({ password: TEST_PASSWORD })
    .expect(429);
  expect(res.body.error).toBeTruthy();
  expect(res.headers["retry-after"]).toBeTruthy();
  expect(log).toHaveBeenCalledTimes(11);
  expect(JSON.stringify(log.mock.calls)).not.toContain(TEST_PASSWORD);
});
test("unexpected database error returns correlation ID without details", async () => {
  const log = vi.fn();
  vi.spyOn(pool, "query").mockRejectedValueOnce(new Error("private data"));
  const res = await request(createApp({ log })).get("/api/posts").expect(500);
  expect(res.headers["x-request-id"]).toBeTruthy();
  expect(JSON.stringify([res.body, log.mock.calls])).not.toContain(
    "private data",
  );
  vi.restoreAllMocks();
});
test("rejects incomplete startup credentials", async () => {
  const { validateAuth } = await import("../auth.js");
  expect(() => validateAuth({})).toThrow("JWT_SECRET");
});
