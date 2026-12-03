import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import multer from "multer";
import { ZodError } from "zod";
import { isProd } from "../config/env.js";
import { captureException } from "../config/sentry.js";
import { HttpError } from "../utils/errors.js";

const send = (res: Response, status: number, message: string, extra: Record<string, unknown> = {}) =>
  res.status(status).json({ success: false, message, ...extra, requestId: res.getHeader("X-Request-Id") }); // lets a user quote the id in a bug report

/** Consistent error shape: { success:false, message, code?, errors? } */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError && err.status >= 500) captureException(err, { user: req.user?._id?.toString(), path: req.path });
  if (err instanceof HttpError) return send(res, err.status, err.message, { code: err.code, errors: err.details });
  if (err instanceof ZodError)
    return send(res, 400, "Invalid request", {
      code: "validation_error",
      errors: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    });
  if (err instanceof multer.MulterError) return send(res, 400, `Upload error: ${err.message}`, { code: "upload_error" });
  if (err instanceof jwt.TokenExpiredError) return send(res, 401, "Token expired", { code: "token_expired" });
  if (err instanceof jwt.JsonWebTokenError) return send(res, 401, "Invalid token", { code: "invalid_token" });
  if (err instanceof mongoose.Error.ValidationError)
    return send(res, 400, "Validation error", {
      code: "validation_error",
      errors: Object.values(err.errors).map((e) => ({ field: e.path, message: e.message })),
    });
  if (err instanceof mongoose.Error.CastError) return send(res, 400, `Invalid ${err.path}`, { code: "bad_request" });
  if ((err as { code?: number })?.code === 11000) return send(res, 409, "Duplicate value", { code: "conflict" });
  if ((err as { type?: string })?.type === "entity.too.large") return send(res, 413, "Request body too large", { code: "payload_too_large" });
  if ((err as { type?: string })?.type === "entity.parse.failed") return send(res, 400, "Malformed JSON", { code: "bad_request" });

  captureException(err, { user: req.user?._id?.toString(), path: req.path }); // only unexpected errors reach here; 4xx returned above
  console.error("[error]", err instanceof Error ? (isProd ? err.message : err.stack) : err);
  return send(res, 500, "Internal server error", { code: "internal_error" });
}

export const notFoundHandler = (_req: Request, res: Response) => send(res, 404, "Route not found", { code: "not_found" });
