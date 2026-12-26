import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { z } from "zod";

const credentials = z.object({
  JWT_SECRET: z.string().min(32),
  ADMIN_PASSWORD_HASH: z
    .string()
    .regex(/^\$2[ab]\$(1[0-5])\$[./A-Za-z0-9]{53}$/),
});
export function validateAuth(env) {
  const config = credentials.safeParse(env);
  if (!config.success)
    throw new Error(
      "Set JWT_SECRET (32+ characters) and ADMIN_PASSWORD_HASH (bcrypt cost 10–15)",
    );
  return config.data;
}
const { JWT_SECRET, ADMIN_PASSWORD_HASH } = validateAuth(process.env);
const origin = { issuer: "paper-trail", audience: "editor" };
export function verifyPassword(password) {
  return bcrypt.compare(password, ADMIN_PASSWORD_HASH);
}
export function signToken() {
  return jwt.sign({ admin: true }, JWT_SECRET, {
    ...origin,
    algorithm: "HS256",
    expiresIn: "2h",
  });
}
export function requireAuth(req, res, next) {
  const match = /^Bearer ([^ ]+)$/i.exec(req.get("authorization") ?? "");
  if (match) {
    try {
      const claims = jwt.verify(match[1], JWT_SECRET, {
        ...origin,
        algorithms: ["HS256"],
        maxAge: "2h",
      });
      if (claims.admin === true && Number.isInteger(claims.exp)) return next();
    } catch {
      /* Do not disclose which check failed. */
    }
  }
  return res
    .set("WWW-Authenticate", "Bearer")
    .status(401)
    .json({ error: "Sign in to continue." });
}
