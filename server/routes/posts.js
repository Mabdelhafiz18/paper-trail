import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth } from "../auth.js";
import * as schema from "../modules/posts/schema.js";
import {
  listPosts,
  publishedPost,
  relatedPosts,
  editorPost,
} from "../modules/posts/repository.js";
import {
  createPost,
  updatePost,
  removePost,
  required,
  PostError,
} from "../modules/posts/service.js";

const router = Router();
export const adminRouter = Router();

function handle(action) {
  return async (req, res, next) => {
    try {
      await action(req, res);
    } catch (error) {
      if (error instanceof ZodError) {
        const errors = error.issues.map((issue) =>
          [issue.path.join("."), issue.message].filter(Boolean).join(": "),
        );
        return res.status(400).json({ error: "Invalid request", errors });
      }
      if (error instanceof PostError)
        return res.status(error.status).json({ error: error.message });
      next(error);
    }
  };
}

function postId(req) {
  return required(schema.id.safeParse(req.params.id).data);
}

router.get(
  "/",
  handle(async (req, res) => {
    res.json(await listPosts(schema.listQuery.parse(req.query)));
  }),
);

router.get(
  "/:slug",
  handle(async (req, res) => {
    res.json(required(await publishedPost(schema.slug.parse(req.params.slug))));
  }),
);

router.get(
  "/:slug/related",
  handle(async (req, res) => {
    res.json(required(await relatedPosts(schema.slug.parse(req.params.slug))));
  }),
);

adminRouter.use(requireAuth, (_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

adminRouter.get(
  "/",
  handle(async (req, res) => {
    res.json(await listPosts(schema.listQuery.parse(req.query), true));
  }),
);

adminRouter.get(
  "/:id",
  handle(async (req, res) => {
    res.json(required(await editorPost(postId(req))));
  }),
);

router.post(
  "/",
  requireAuth,
  handle(async (req, res) => {
    res.status(201).json(await createPost(schema.create.parse(req.body)));
  }),
);

router.put(
  "/:id",
  requireAuth,
  handle(async (req, res) => {
    res.json(await updatePost(postId(req), schema.replace.parse(req.body)));
  }),
);

router.delete(
  "/:id",
  requireAuth,
  handle(async (req, res) => {
    const id = postId(req);
    const { revision } = schema.revisionQuery.parse(req.query);
    await removePost(id, revision);
    res.status(204).end();
  }),
);

export default router;
