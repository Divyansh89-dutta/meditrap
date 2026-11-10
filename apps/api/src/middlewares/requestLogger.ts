import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";

/** Request id + one access-log line per request. Logs path only (never query strings, bodies or headers). */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const id = req.get("x-request-id")?.slice(0, 64) || randomUUID();
  res.setHeader("x-request-id", id);
  if (env.NODE_ENV === "test") return next();
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(JSON.stringify({ id, method: req.method, path: req.originalUrl.split("?")[0], status: res.statusCode, ms: Math.round(ms), user: req.user?._id.toString() }));
  });
  next();
}
