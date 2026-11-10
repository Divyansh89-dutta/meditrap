import type { NextFunction, Request, Response } from "express";
import { badRequest } from "../utils/errors.js";

/**
 * Rejects Mongo operator injection (`{"email": {"$gt": ""}}`) at the door. Replaces express-mongo-sanitize,
 * which mutates `req.query` and breaks on Express 5. Zod validation is the real defence; this is belt and braces.
 */
function hasOperatorKey(v: unknown, depth = 0): boolean {
  if (v === null || typeof v !== "object" || depth > 12) return false;
  for (const [k, val] of Object.entries(v)) {
    if (k.startsWith("$") || k.includes(".")) return true;
    if (hasOperatorKey(val, depth + 1)) return true;
  }
  return false;
}

export function noSqlGuard(req: Request, _res: Response, next: NextFunction) {
  if (hasOperatorKey(req.body) || hasOperatorKey(req.query)) throw badRequest("Invalid characters in request keys");
  next();
}
