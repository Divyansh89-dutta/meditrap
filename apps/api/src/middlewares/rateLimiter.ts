import type { Request, Response } from "express";
import rateLimit, { type Options } from "express-rate-limit";
import { env } from "../config/env.js";

const make = (message: string, opts: Partial<Options>) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => env.NODE_ENV === "test",
    handler: (_req: Request, res: Response) => void res.status(429).json({ success: false, message, code: "rate_limited" }),
    ...opts,
  });

const byUser = (req: Request) => req.user?._id.toString() ?? req.ip ?? "anon";

/** Failed attempts only: successful logins don't burn the budget. */
export const authLimiter = make("Too many attempts. Please try again later.", { limit: 5, skipSuccessfulRequests: true });
export const paymentLimiter = make("Too many payment attempts. Please try again later.", { limit: 10, keyGenerator: byUser });
export const refreshLimiter = make("Too many refresh attempts. Please try again later.", { limit: 10 });
export const generalLimiter = make("Too many requests. Please try again later.", { limit: 100 });
