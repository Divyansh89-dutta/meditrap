import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

/** Only ids we are happy to echo into headers and log lines: a client-supplied id is untrusted input. */
const SAFE = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Gives every request an id (the caller's X-Request-Id if it is well-formed, otherwise a fresh UUID), exposes it as
 * `req.requestId` and in the response header, so a user's "it failed" can be traced to one request in the logs.
 * Mount it first.
 */
export function requestId(req: Request, res: Response, next: NextFunction) {
  const given = req.get("x-request-id");
  const id = given && SAFE.test(given) ? given : randomUUID();
  req.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
}
