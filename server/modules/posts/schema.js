import { z } from "zod";

// PostgreSQL text cannot store NUL. Reject it before any query, including search.
const text = z
  .string()
  .refine((value) => !value.includes("\0"), "Cannot contain NUL");
const positiveInt = z.number().int().positive().max(2147483647);
const decimal = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(positiveInt);
export const id = decimal;
export const revisionQuery = z.strictObject({ revision: decimal });
export const slug = text.max(512);

const tag = text
  .trim()
  .toLowerCase()
  .min(1)
  .max(40)
  .refine(
    (value) => value !== "." && value !== "..",
    "Tags cannot be relative path segments",
  )
  .refine(
    (value) => !/[,\p{Cc}]/u.test(value),
    "Tags cannot contain commas or control characters",
  );
const tags = z
  .union([
    text.max(200).transform((value) => (value.trim() ? value.split(",") : [])),
    z.array(z.string()).max(10),
  ])
  .pipe(z.array(tag).max(10))
  .transform((values) => [...new Set(values)])
  .refine(
    (values) => values.join(",").length <= 200,
    "Tags exceed 200 characters",
  );

export const listQuery = z.strictObject({
  page: decimal.pipe(z.number().max(100000)).default(1),
  limit: decimal.pipe(z.number().max(50)).default(12),
  sort: z.enum(["newest", "oldest", "most-tags", "relevance"]).optional(),
  tag: tag.optional(),
  q: text.max(200).trim().optional(),
});

const post = z.strictObject({
  title: text.max(200).trim().default(""),
  excerpt: text.max(500).trim().default(""),
  body: text.max(50000).default(""),
  tags: tags.default([]),
  cover_url: text
    .max(2000)
    .trim()
    .refine((value) => {
      if (!value) return true;
      const url = URL.parse(value);
      return (
        url &&
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password
      );
    }, "Use an HTTP or HTTPS URL without credentials")
    .nullish()
    .transform((value) => value || null),
  status: z.enum(["draft", "published"]),
});

export const create = post.extend({
  status: post.shape.status.default("published"),
});
export const replace = post.extend({
  status: post.shape.status.optional(),
  revision: positiveInt,
});
export const publication = z.object({
  title: text.trim().min(1, "A title is required for publication"),
  body: text.trim().min(1, "Content is required for publication"),
});
