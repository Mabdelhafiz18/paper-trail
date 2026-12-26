import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { pool, initSchema } from "../db.js";
import { TEST_PASSWORD } from "./setup.js";

// Write routes require auth — log in once and reuse the token via these helpers.
let token;
const authGet = (path) =>
  request(app).get(path).set("Authorization", `Bearer ${token}`);
const authPost = (path) =>
  request(app).post(path).set("Authorization", `Bearer ${token}`);
const authPut = (path) =>
  request(app).put(path).set("Authorization", `Bearer ${token}`);
const authDelete = (path) =>
  request(app).delete(path).set("Authorization", `Bearer ${token}`);

beforeAll(async () => {
  await initSchema();
  const res = await request(app)
    .post("/api/login")
    .send({ password: TEST_PASSWORD });
  expect(res.status).toBe(200);
  token = res.body.token;
});

beforeEach(async () => {
  // Fresh table for every test so they don't depend on each other.
  await pool.query("DELETE FROM posts");
});

afterAll(async () => {
  await pool.end();
});

describe("auth", () => {
  it("POST /api/login returns a token for the correct password", async () => {
    const res = await request(app)
      .post("/api/login")
      .send({ password: TEST_PASSWORD });
    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe("string");
  });

  it("POST /api/login rejects a wrong password with 401", async () => {
    const res = await request(app)
      .post("/api/login")
      .send({ password: "wrong" });
    expect(res.status).toBe(401);
  });

  it("POST /api/login rejects a missing password with 400", async () => {
    const res = await request(app).post("/api/login").send({});
    expect(res.status).toBe(400);
  });

  it("rejects an unauthenticated create with 401", async () => {
    const res = await request(app)
      .post("/api/posts")
      .send({ title: "X", body: "y" });
    expect(res.status).toBe(401);
  });

  it("rejects a bogus token with 401", async () => {
    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", "Bearer not.a.jwt")
      .send({ title: "X", body: "y" });
    expect(res.status).toBe(401);
  });

  it("rejects unauthenticated update and delete with 401", async () => {
    const created = await authPost("/api/posts").send({
      title: "X",
      body: "y",
    });
    const put = await request(app)
      .put(`/api/posts/${created.body.id}`)
      .send({ title: "X", body: "z" });
    const del = await request(app).delete(`/api/posts/${created.body.id}`);
    expect(put.status).toBe(401);
    expect(del.status).toBe(401);
  });

  it("allows a create with a valid token", async () => {
    const res = await authPost("/api/posts").send({
      title: "Authed",
      body: "y",
    });
    expect(res.status).toBe(201);
  });
});

describe("GET /api/posts", () => {
  it("returns an empty first page when there are no posts", async () => {
    const res = await request(app).get("/api/posts");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], page: 1, limit: 12, hasMore: false });
  });

  it("returns posts newest first", async () => {
    await authPost("/api/posts").send({ title: "First", body: "a" });
    await authPost("/api/posts").send({ title: "Second", body: "b" });
    const res = await request(app).get("/api/posts");
    expect(res.body.items.map((p) => p.title)).toEqual(["Second", "First"]);
  });

  it("does not expose the internal full-text search column", async () => {
    await authPost("/api/posts").send({ title: "Hi", body: "x" });
    const res = await request(app).get("/api/posts");
    expect(res.body.items[0]).not.toHaveProperty("search");
  });
});

describe("GET /api/posts?q= (full-text search)", () => {
  beforeEach(async () => {
    await authPost("/api/posts").send({
      title: "Learning PostgreSQL",
      body: "indexes and queries",
      excerpt: "databases are fun",
    });
    await authPost("/api/posts").send({
      title: "React tips",
      body: "hooks and components",
      excerpt: "frontend stuff",
    });
  });

  it("matches a word in the title (case-insensitive)", async () => {
    const res = await request(app).get("/api/posts?q=POSTGRESQL");
    expect(res.body.items.map((p) => p.title)).toEqual(["Learning PostgreSQL"]);
  });

  it("matches a word in the excerpt", async () => {
    const res = await request(app).get("/api/posts?q=frontend");
    expect(res.body.items.map((p) => p.title)).toEqual(["React tips"]);
  });

  it("matches a word that only appears in the body", async () => {
    const res = await request(app).get("/api/posts?q=hooks");
    expect(res.body.items.map((p) => p.title)).toEqual(["React tips"]);
  });

  it("stems words (searching 'query' finds 'queries')", async () => {
    const res = await request(app).get("/api/posts?q=query");
    expect(res.body.items.map((p) => p.title)).toEqual(["Learning PostgreSQL"]);
  });

  it("ranks a title match above a body-only match", async () => {
    await authPost("/api/posts").send({ title: "Signal boost", body: "noise" });
    await authPost("/api/posts").send({
      title: "Quiet",
      body: "a faint signal here",
    });
    const res = await request(app).get("/api/posts?q=signal");
    expect(res.body.items.map((p) => p.title)).toEqual([
      "Signal boost",
      "Quiet",
    ]);
  });

  it("returns an empty array when nothing matches", async () => {
    const res = await request(app).get("/api/posts?q=zzzznope");
    expect(res.body.items).toEqual([]);
  });

  it("ignores a blank query and returns everything", async () => {
    const res = await request(app).get("/api/posts?q=%20");
    expect(res.body.items.length).toBe(2);
  });
});

describe("GET /api/posts?tag= (filter)", () => {
  beforeEach(async () => {
    await authPost("/api/posts").send({
      title: "Node post",
      body: "x",
      tags: "node,backend",
    });
    await authPost("/api/posts").send({
      title: "Design post",
      body: "y",
      tags: "design",
    });
    await authPost("/api/posts").send({
      title: "Nodemon note",
      body: "z",
      tags: "nodemon",
    });
  });

  it("returns only posts carrying the exact tag", async () => {
    const res = await request(app).get("/api/posts?tag=node");
    expect(res.body.items.map((p) => p.title)).toEqual(["Node post"]);
  });

  it("does not match a tag as a substring of another tag", async () => {
    const res = await request(app).get("/api/posts?tag=node");
    expect(res.body.items.every((p) => p.title !== "Nodemon note")).toBe(true);
  });

  it("combines q and tag (both must hold)", async () => {
    const res = await request(app).get("/api/posts?tag=node&q=node");
    expect(res.body.items.map((p) => p.title)).toEqual(["Node post"]);
  });
});

describe("GET /api/posts?sort=", () => {
  it("sorts oldest first", async () => {
    await authPost("/api/posts").send({ title: "One", body: "x" });
    await authPost("/api/posts").send({ title: "Two", body: "y" });
    const res = await request(app).get("/api/posts?sort=oldest");
    expect(res.body.items.map((p) => p.title)).toEqual(["One", "Two"]);
  });

  it("sorts most-tagged first", async () => {
    await authPost("/api/posts").send({ title: "None", body: "x" });
    await authPost("/api/posts").send({
      title: "Three",
      body: "y",
      tags: "a,b,c",
    });
    await authPost("/api/posts").send({
      title: "One tag",
      body: "z",
      tags: "a",
    });
    const res = await request(app).get("/api/posts?sort=most-tags");
    expect(res.body.items.map((p) => p.title)).toEqual([
      "Three",
      "One tag",
      "None",
    ]);
  });

  it("defaults to newest first", async () => {
    await authPost("/api/posts").send({ title: "First", body: "x" });
    await authPost("/api/posts").send({ title: "Second", body: "y" });
    const res = await request(app).get("/api/posts");
    expect(res.body.items.map((p) => p.title)).toEqual(["Second", "First"]);
  });

  it("rejects unknown sort values instead of silently changing order", async () => {
    await request(app).get("/api/posts?sort=bogus").expect(400);
  });
});

describe("POST /api/posts", () => {
  it("creates a post and returns 201 with id, slug, and cleaned tags", async () => {
    const res = await authPost("/api/posts").send({
      title: "Hello, World!",
      body: "# hi",
      tags: "A, b ,a",
    });
    expect(res.status).toBe(201);
    expect(typeof res.body.id).toBe("number");
    expect(res.body.slug).toBe("hello-world");
    expect(res.body.tags).toEqual(["a", "b"]);
    expect(res.body.created_at).toBeTruthy();
  });

  it("preserves international titles and Markdown indentation in public articles", async () => {
    const post = { title: "Précis — 2026", body: "    code block", tags: "" };
    const created = await authPost("/api/posts").send(post).expect(201);
    expect(created.body.slug).toBe("précis-2026");
    const live = await request(app)
      .get("/api/posts/" + encodeURIComponent(created.body.slug))
      .expect(200);
    expect(live.body.body).toBe("    code block");
    expect(live.body.tags).toEqual([]);
  });

  it("rejects a missing title with 400 and an errors array", async () => {
    const res = await authPost("/api/posts").send({ body: "x" });
    expect(res.status).toBe(400);
    expect(Array.isArray(res.body.errors)).toBe(true);
  });

  it("rejects a missing body with 400", async () => {
    const res = await authPost("/api/posts").send({ title: "x" });
    expect(res.status).toBe(400);
  });

  it("generates unique slugs for duplicate titles", async () => {
    const a = await authPost("/api/posts").send({ title: "Dup", body: "x" });
    const b = await authPost("/api/posts").send({ title: "Dup", body: "y" });
    expect(a.body.slug).toBe("dup");
    expect(b.body.slug).toBe("dup-2");
  });

  it("rejects an over-long title with 400", async () => {
    const res = await authPost("/api/posts").send({
      title: "a".repeat(201),
      body: "x",
    });
    expect(res.status).toBe(400);
  });

  it("rejects an over-long excerpt with 400", async () => {
    const res = await authPost("/api/posts").send({
      title: "T",
      body: "x",
      excerpt: "a".repeat(501),
    });
    expect(res.status).toBe(400);
  });

  it("rejects an over-long body with 400", async () => {
    const res = await authPost("/api/posts").send({
      title: "T",
      body: "a".repeat(50001),
    });
    expect(res.status).toBe(400);
  });

  it("rejects over-long tags with 400", async () => {
    const res = await authPost("/api/posts").send({
      title: "T",
      body: "x",
      tags: "a".repeat(201),
    });
    expect(res.status).toBe(400);
  });

  it("accepts content at the limits", async () => {
    const res = await authPost("/api/posts").send({
      title: "a".repeat(200),
      body: "a".repeat(50000),
      excerpt: "a".repeat(500),
    });
    expect(res.status).toBe(201);
  });
});

describe("GET /api/posts/:slug", () => {
  it("returns a post by slug", async () => {
    await authPost("/api/posts").send({ title: "Find Me", body: "x" });
    const res = await request(app).get("/api/posts/find-me");
    expect(res.status).toBe(200);
    expect(res.body.title).toBe("Find Me");
  });

  it("returns 404 for an unknown slug", async () => {
    const res = await request(app).get("/api/posts/nope");
    expect(res.status).toBe(404);
  });
});

describe("PUT /api/posts/:id", () => {
  it("preserves public links when the title changes", async () => {
    const created = await authPost("/api/posts").send({
      title: "Old",
      body: "x",
    });
    const res = await authPut(`/api/posts/${created.body.id}`).send({
      revision: created.body.revision,
      title: "New Title",
      body: "y",
    });
    expect(res.status).toBe(200);
    expect(res.body.title).toBe("New Title");
    expect(res.body.slug).toBe("old");
    expect(res.body.revision).toBe(2);
  });

  it("keeps the slug when the title is unchanged", async () => {
    const created = await authPost("/api/posts").send({
      title: "Same",
      body: "x",
    });
    const res = await authPut(`/api/posts/${created.body.id}`).send({
      revision: created.body.revision,
      title: "Same",
      body: "updated body",
    });
    expect(res.body.slug).toBe("same");
    expect(res.body.body).toBe("updated body");
  });

  it("returns 404 when updating a missing post", async () => {
    const res = await authPut("/api/posts/9999").send({
      revision: 1,
      title: "x",
      body: "y",
    });
    expect(res.status).toBe(404);
  });

  it("returns 404 for a non-numeric id instead of erroring", async () => {
    const res = await authPut("/api/posts/abc").send({ title: "x", body: "y" });
    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/posts/:id", () => {
  it("deletes a post and returns 204", async () => {
    const created = await authPost("/api/posts").send({
      title: "Bye",
      body: "x",
    });
    const res = await authDelete(
      `/api/posts/${created.body.id}?revision=${created.body.revision}`,
    );
    expect(res.status).toBe(204);
    const after = await request(app).get("/api/posts/bye");
    expect(after.status).toBe(404);
  });

  it("returns 404 when deleting a missing post", async () => {
    const res = await authDelete("/api/posts/9999?revision=1");
    expect(res.status).toBe(404);
  });

  it("returns 404 for a non-numeric id", async () => {
    const res = await authDelete("/api/posts/abc");
    expect(res.status).toBe(404);
  });
});

describe("cover_url", () => {
  it("stores a valid https cover_url on create", async () => {
    const res = await authPost("/api/posts").send({
      title: "T",
      body: "b",
      cover_url: "https://example.com/x.jpg",
    });
    expect(res.status).toBe(201);
    expect(res.body.cover_url).toBe("https://example.com/x.jpg");
  });

  it("is null when omitted", async () => {
    const res = await authPost("/api/posts").send({ title: "T", body: "b" });
    expect(res.body.cover_url).toBeNull();
  });

  it("rejects a non-http(s) cover_url with 400", async () => {
    const res = await authPost("/api/posts").send({
      title: "T",
      body: "b",
      cover_url: "javascript:alert(1)",
    });
    expect(res.status).toBe(400);
  });

  it("rejects a too-long cover_url with 400", async () => {
    const res = await authPost("/api/posts").send({
      title: "T",
      body: "b",
      cover_url: "https://e.com/" + "a".repeat(3000),
    });
    expect(res.status).toBe(400);
  });

  it("updates cover_url", async () => {
    const c = await authPost("/api/posts").send({ title: "T", body: "b" });
    const res = await authPut(`/api/posts/${c.body.id}`).send({
      revision: c.body.revision,
      title: "T",
      body: "b",
      cover_url: "https://example.com/new.png",
    });
    expect(res.body.cover_url).toBe("https://example.com/new.png");
  });
});

describe("GET /api/posts/:slug/related", () => {
  it("returns tag-related posts, most overlap first, excluding self", async () => {
    await authPost("/api/posts").send({
      title: "Base",
      body: "b",
      tags: "a,b,c",
    });
    await authPost("/api/posts").send({
      title: "Two shared",
      body: "b",
      tags: "a,b",
    });
    await authPost("/api/posts").send({
      title: "One shared",
      body: "b",
      tags: "a",
    });
    await authPost("/api/posts").send({ title: "None", body: "b", tags: "x" });
    const res = await request(app).get("/api/posts/base/related");
    expect(res.status).toBe(200);
    expect(res.body.map((p) => p.title)).toEqual(["Two shared", "One shared"]);
  });

  it("returns an empty array when the post has no tags", async () => {
    await authPost("/api/posts").send({ title: "NoTags", body: "b" });
    const res = await request(app).get("/api/posts/notags/related");
    expect(res.body).toEqual([]);
  });

  it("returns 404 for an unknown slug", async () => {
    const res = await request(app).get("/api/posts/nope/related");
    expect(res.status).toBe(404);
  });

  it("returns at most 3", async () => {
    await authPost("/api/posts").send({
      title: "B",
      body: "b",
      tags: "a,b,c,d",
    });
    for (const t of ["p1", "p2", "p3", "p4"]) {
      await authPost("/api/posts").send({ title: t, body: "b", tags: "a" });
    }
    const res = await request(app).get("/api/posts/b/related");
    expect(res.body.length).toBe(3);
  });
});

describe("Post input boundaries", () => {
  it.each([
    { tags: [1] },
    { tags: ["web,sql"] },
    { tags: ["  "] },
    { tags: ["a".repeat(41)] },
    { tags: Array.from({ length: 11 }, (_, i) => `tag${i}`) },
    { tags: Array.from({ length: 6 }, (_, i) => `${i}${"a".repeat(33)}`) },
    { tags: { label: "web" } },
    { excerpt: 42 },
    { body: "bad\0text" },
    { title: "\t" },
    { cover_url: 7 },
    { cover_url: "broken" },
    { cover_url: "https://username@example.org/image.png" },
    { tags: [".."] },
    { tags: ["."] },
    { status: "private" },
    { admin: true },
  ])("rejects invalid values %j before persistence", async (fields) => {
    const res = await authPost("/api/posts").send({
      title: "Post",
      body: "Test",
      ...fields,
    });
    expect(res.status).toBe(400);
    expect(res.body.errors.length).toBeGreaterThan(0);
    expect((await pool.query("SELECT id FROM posts")).rowCount).toBe(0);
  });

  it.each([
    "page=0",
    "page=1.5",
    "page=100001",
    "limit=51",
    "limit=1&limit=2",
    "sort=constructor",
    "tag=" + "x".repeat(41),
    "q=" + "x".repeat(201),
    "q=%00",
  ])("rejects invalid list query %s", async (query) => {
    await request(app)
      .get("/api/posts?" + query)
      .expect(400);
  });

  it("reports missing for IDs outside PostgreSQL integer range", async () => {
    await authGet("/api/admin/posts/2147483648").expect(404);
    await authDelete("/api/posts/2147483648?revision=1").expect(404);
    await authPut("/api/posts/2147483648").send({ revision: 1 }).expect(404);
  });

  it("normalizes mixed-case tags and treats wildcard characters literally", async () => {
    await authPost("/api/posts")
      .send({ title: "Public", body: "Body", tags: "Web" })
      .expect(201);
    const saved = await authPost("/api/posts")
      .send({
        title: "Wildcard",
        body: "Body",
        tags: [" WE% ", "we%", "WE_"],
      })
      .expect(201);
    expect(saved.body.tags).toEqual(["we%", "we_"]);
    for (const tag of ["we%", "WE_"]) {
      const result = await request(app)
        .get("/api/posts")
        .query({ tag })
        .expect(200);
      expect(result.body.items.map((p) => p.slug)).toEqual(["wildcard"]);
    }
    await request(app).get("/api/posts/wildcard/related").expect(200, []);
  });
});

describe("Feed summaries", () => {
  it("provides stable pages under tied timestamps and exposes reading time without the body", async () => {
    for (const title of ["First", "Second", "Third"]) {
      await authPost("/api/posts")
        .send({ title, body: "word ".repeat(400), tags: "web" })
        .expect(201);
    }
    await pool.query("UPDATE posts SET published_at = NOW()");
    const a = await request(app).get("/api/posts?limit=2").expect(200);
    const b = await request(app).get("/api/posts?page=2&limit=2").expect(200);
    expect(a.body).toMatchObject({ page: 1, limit: 2, hasMore: true });
    expect(b.body).toMatchObject({ page: 2, limit: 2, hasMore: false });
    expect(a.body.items.map((p) => p.title)).toEqual(["Third", "Second"]);
    expect(b.body.items.map((p) => p.title)).toEqual(["First"]);
    expect(a.body.items[0].reading_minutes).toBe(2);
    const related = await request(app)
      .get("/api/posts/first/related")
      .expect(200);
    expect(related.body.map((p) => p.title)).toEqual(["Third", "Second"]);
    for (const post of [...a.body.items, ...related.body]) {
      expect(post).not.toHaveProperty("body");
      expect(post).not.toHaveProperty("search");
    }
  });

  it("distinguishes explicit newest from relevance for matching posts", async () => {
    await authPost("/api/posts")
      .send({ title: "Signal", body: "notes" })
      .expect(201);
    await authPost("/api/posts")
      .send({ title: "Noise", body: "signal" })
      .expect(201);
    const recent = await request(app)
      .get("/api/posts?q=signal&sort=newest")
      .expect(200);
    const ranked = await request(app)
      .get("/api/posts?q=signal&sort=relevance")
      .expect(200);
    expect(recent.body.items[0].title).toBe("Noise");
    expect(ranked.body.items[0].title).toBe("Signal");
  });
});

describe("Drafts and publication", () => {
  it("requires authentication for all editor reads", async () => {
    await request(app).get("/api/admin/posts").expect(401);
    await request(app).get("/api/admin/posts/1").expect(401);
    await authGet("/api/admin/posts/99999").expect(404);
  });

  it("excludes private posts from every public surface", async () => {
    await authPost("/api/posts")
      .send({ title: "Public", body: "text", tags: "web" })
      .expect(201);
    const { body: draft } = await authPost("/api/posts")
      .send({
        status: "draft",
        title: "Secret",
        body: "Private content",
        tags: ["web"],
      })
      .expect(201);
    expect(draft).toMatchObject({
      revision: 1,
      status: "draft",
      published_at: null,
    });
    const editor = await authGet(`/api/admin/posts/${draft.id}`).expect(200);
    expect(editor.headers["cache-control"]).toContain("no-store");
    expect(editor.body).toEqual(draft);
    const drafts = await authGet("/api/admin/posts").expect(200);
    expect(drafts.body.items.map((p) => p.id)).toEqual([draft.id]);
    for (const query of ["", "?tag=web", "?q=secret", "?q=private&tag=web"]) {
      const result = await request(app)
        .get("/api/posts" + query)
        .expect(200);
      expect(result.body.items.map((p) => p.id)).not.toContain(draft.id);
    }
    await request(app).get("/api/posts/public/related").expect(200, []);
    await request(app)
      .get("/api/posts/" + draft.slug)
      .expect(404);
    await request(app)
      .get("/api/posts/" + draft.slug + "/related")
      .expect(404);
  });

  it("allows incomplete autosaves, requires content at publication and prevents unpublishing", async () => {
    const { body: draft } = await authPost("/api/posts")
      .send({ status: "draft" })
      .expect(201);
    const path = "/api/posts/" + draft.id;
    const edit = await authPut(path)
      .send({ title: "Rewritten", revision: 1 })
      .expect(200);
    expect(edit.body).toMatchObject({
      status: "draft",
      revision: 2,
      published_at: null,
    });
    await authPut(path)
      .send({ revision: 2, status: "published", title: "Rewritten" })
      .expect(400);
    await authPost("/api/posts")
      .send({ title: "Rewritten", body: "first" })
      .expect(201);
    const { body: live } = await authPut(path)
      .send({
        revision: 2,
        status: "published",
        title: "Rewritten",
        body: "second",
      })
      .expect(200);
    expect(live).toMatchObject({
      status: "published",
      slug: "rewritten-2",
      revision: 3,
    });
    expect(live.published_at).toBeTruthy();
    await authPut(path).send({ revision: 3, status: "draft" }).expect(409);
    const visible = await request(app)
      .get("/api/posts/rewritten-2")
      .expect(200);
    expect(visible.body).toEqual(live);
    const drafts = await authGet("/api/admin/posts").expect(200);
    expect(drafts.body.items).toEqual([]);
  });
});

describe("Concurrent writes", () => {
  it("persists twelve simultaneous creates with distinct slugs on repeated bursts", async () => {
    for (let round = 0; round < 3; round++) {
      const title = "Concurrent " + round;
      const created = await Promise.all(
        Array.from({ length: 12 }, (_, i) =>
          authPost("/api/posts").send({ title, body: "post " + i }),
        ),
      );
      expect(created.map((r) => r.status)).toEqual(Array(12).fill(201));
      expect(new Set(created.map((r) => r.body.slug)).size).toBe(12);
      const { rows } = await pool.query(
        "SELECT DISTINCT body FROM posts WHERE title = $1",
        [title],
      );
      expect(rows).toHaveLength(12);
    }
  });

  it("rejects missing or malformed revisions and keeps the original post", async () => {
    const { body: post } = await authPost("/api/posts")
      .send({ title: "One", body: "content" })
      .expect(201);
    const path = "/api/posts/" + post.id;
    await authPut(path).send({ title: "Two", body: "new" }).expect(400);
    await authPut(path)
      .send({ title: "Two", body: "new", revision: "1" })
      .expect(400);
    await authDelete(path).expect(400);
    await authDelete(path + "?revision=0").expect(400);
    await request(app).get("/api/posts/one").expect(200, post);
  });

  it("permits one writer per revision and protects newer edits from stale deletion", async () => {
    const { body: post } = await authPost("/api/posts")
      .send({ title: "Race", body: "original" })
      .expect(201);
    const path = "/api/posts/" + post.id;
    const edits = await Promise.all(
      ["left", "right"].map((body) =>
        authPut(path).send({ title: "Race", body, revision: 1 }),
      ),
    );
    expect(edits.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = edits.find((r) => r.status === 200).body;
    expect(winner.revision).toBe(2);
    await authDelete(path + "?revision=1").expect(409);
    await request(app).get("/api/posts/race").expect(200, winner);
    await authDelete(path + "?revision=2").expect(204);
    await authPut(path)
      .send({ title: "Race", body: "delayed", revision: 2 })
      .expect(404);
  });
});
