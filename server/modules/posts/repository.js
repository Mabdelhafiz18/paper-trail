import { pool } from "../../db.js";

const summary = `id, slug, title, excerpt, tags, author, cover_url, created_at,
  updated_at, published_at, reading_minutes, status, revision`;
const detail = `${summary}, body`;

export async function listPosts({ page, limit, tag, q, sort }, drafts = false) {
  const conditions = [drafts ? "status = 'draft'" : "status = 'published'"];
  const params = [];
  const date = drafts ? "updated_at" : "published_at";
  let order = `${date} DESC, id DESC`;

  if (q) {
    params.push(q);
    const query = "websearch_to_tsquery('english', $1)";
    conditions.push(`search @@ ${query}`);
    if (!sort || sort === "relevance")
      order = `ts_rank(search, ${query}) DESC, ${order}`;
  }
  if (tag) conditions.push(`tags @> $${params.push([tag])}::text[]`);
  if (sort === "oldest") order = `${date} ASC, id ASC`;
  if (sort === "most-tags") order = `cardinality(tags) DESC, ${order}`;

  // The extra summary answers hasMore without counting the entire result set.
  const limitParam = params.push(limit + 1);
  const offsetParam = params.push((page - 1) * limit);
  const { rows } = await pool.query(
    `SELECT ${summary} FROM posts
     WHERE ${conditions.join(" AND ")}
     ORDER BY ${order}
     LIMIT $${limitParam} OFFSET $${offsetParam}`,
    params,
  );
  return {
    items: rows.slice(0, limit),
    page,
    limit,
    hasMore: rows.length > limit,
  };
}

export async function publishedPost(slug) {
  const { rows } = await pool.query(
    `SELECT ${detail} FROM posts WHERE status = 'published' AND slug = $1`,
    [slug],
  );
  return rows[0];
}

export async function editorPost(id) {
  const { rows } = await pool.query(
    `SELECT ${detail} FROM posts WHERE id = $1`,
    [id],
  );
  return rows[0];
}

export async function relatedPosts(slug) {
  const {
    rows: [post],
  } = await pool.query(
    "SELECT id, tags FROM posts WHERE status = 'published' AND slug = $1",
    [slug],
  );
  if (!post) return null;
  if (!post.tags.length) return [];

  const { rows } = await pool.query(
    `SELECT ${summary} FROM posts
     WHERE status = 'published' AND id <> $1 AND tags && $2::text[]
     ORDER BY (SELECT count(*) FROM unnest(tags) AS tag WHERE tag = ANY($2::text[])) DESC,
              published_at DESC, id DESC
     LIMIT 3`,
    [post.id, post.tags],
  );
  return rows;
}

export async function version(id) {
  const { rows } = await pool.query(
    "SELECT status, revision, slug FROM posts WHERE id = $1",
    [id],
  );
  return rows[0];
}

function values(
  { title, excerpt, body, tags, cover_url, status, reading_minutes },
  slug,
) {
  return [slug, title, excerpt, body, tags, cover_url, status, reading_minutes];
}

export async function insertPost(post, slug) {
  const { rows } = await pool.query(
    `INSERT INTO posts (slug, title, excerpt, body, tags, cover_url, status, reading_minutes, published_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $7 = 'published' THEN now() END)
     ON CONFLICT (slug) DO NOTHING
     RETURNING ${detail}`,
    values(post, slug),
  );
  return rows[0];
}

export async function replacePost(id, post, slug) {
  const { rows } = await pool.query(
    `UPDATE posts
     SET slug = $1, title = $2, excerpt = $3, body = $4, tags = $5, cover_url = $6,
         status = $7, reading_minutes = $8, revision = revision + 1, updated_at = now(),
         published_at = CASE WHEN $7 = 'published' THEN coalesce(published_at, now()) END
     WHERE id = $9 AND revision = $10
     RETURNING ${detail}`,
    [...values(post, slug), id, post.revision],
  );
  return rows[0];
}

export async function deletePost(id, revision) {
  const { rowCount } = await pool.query(
    "DELETE FROM posts WHERE id = $1 AND revision = $2",
    [id, revision],
  );
  return rowCount;
}
