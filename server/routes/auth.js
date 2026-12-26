import { Router } from "express";
import { z } from "zod";
import { verifyPassword, signToken } from "../auth.js";
const router = Router();
const login = z.object({
  password: z
    .string()
    .min(1)
    .refine((value) => Buffer.byteLength(value) <= 72),
});
router.post("/", async (req, res, next) => {
  try {
    const parsed = login.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: "Enter a password of up to 72 bytes." });
    if (!(await verifyPassword(parsed.data.password)))
      return res.status(401).json({ error: "Incorrect password." });
    res.json({ token: signToken() });
  } catch (error) {
    next(error);
  }
});
export default router;
