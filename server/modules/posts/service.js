import { randomUUID } from "node:crypto";
import * as db from "./repository.js";
import { publication } from "./schema.js";

export class PostError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function required(value) {
  if (!value) throw new PostError(404, "Post not found");
  return value;
}

function prepare(post) {
  if (post.status === "published") publication.parse(post);
  const words = post.body.trim().split(/\s+/u).length;
  return { ...post, reading_minutes: Math.max(1, Math.round(words / 200)) };
}

// Never reserve a human-readable URL for private content. Once published,
// edits retain that URL. Only the database decides whether a slug is taken.
async function publishWithSlug(title, write) {
  const base =
    title
      .normalize("NFC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "") || "post";
  const candidates = [
    base,
    `${base}-2`,
    `${base}-3`,
    `${base}-${randomUUID()}`,
  ];
  for (const slug of candidates) {
    try {
      const saved = await write(slug);
      if (saved) return saved;
    } catch (error) {
      // INSERT uses ON CONFLICT. UPDATE on first publication can raise 23505.
      if (error.code !== "23505" || error.constraint !== "posts_slug_key")
        throw error;
    }
  }
  throw new PostError(
    409,
    "Could not assign a unique address. Retry publication.",
  );
}

export async function createPost(input) {
  const post = prepare(input);
  if (post.status === "draft") {
    const saved = await db.insertPost(post, randomUUID());
    if (!saved)
      throw new PostError(409, "Could not create draft. Please retry.");
    return saved;
  }
  return publishWithSlug(post.title, (slug) => db.insertPost(post, slug));
}

function stale() {
  throw new PostError(
    409,
    "The post has changed. Reload the latest revision before saving.",
  );
}

async function missedWrite(id) {
  required(await db.version(id));
  stale();
}

export async function updatePost(id, input) {
  const current = required(await db.version(id));
  if (current.revision !== input.revision) stale();
  if (current.status === "published" && input.status === "draft") {
    throw new PostError(409, "A published post cannot become a draft");
  }

  const post = prepare({ ...input, status: input.status ?? current.status });
  // The previous read determines workflow only. The UPDATE rechecks revision
  // atomically in case another tab saved or deleted the post in the meantime.
  const save = async (slug) =>
    (await db.replacePost(id, post, slug)) ?? missedWrite(id);
  return current.status === post.status
    ? save(current.slug)
    : publishWithSlug(post.title, save);
}

export async function removePost(id, revision) {
  if (!(await db.deletePost(id, revision))) await missedWrite(id);
}
