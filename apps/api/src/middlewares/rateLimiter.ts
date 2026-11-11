import jwt from "jsonwebtoken";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import rateLimit, { type Options, type RateLimitInfo } from "express-rate-limit";
import { env, isProd } from "../config/env.js";
import { MongoRateLimitStore } from "../utils/rateLimitStore.js";

/** Production: shared MongoDB store (survives restarts, works across instances). Dev/test: in-memory (default). */
export const rateLimitStoreName: "mongodb" | "memory" = isProd ? "mongodb" : "memory";

const MIN = 60 * 1000;
const QUARTER = 15 * MIN;

/** Rate limits are off in tests unless a test opts in with RATE_LIMIT_IN_TEST=1. */
const disabled = (req: Request) =>
  (env.NODE_ENV === "test" && !process.env.RATE_LIMIT_IN_TEST) || (!isProd && env.NODE_ENV !== "test" && req.user?.role === "admin"); // dev: admins skip limits

const make = (name: string, message: string, opts: Partial<Options> & { windowMs?: number }) => {
  const windowMs = opts.windowMs ?? QUARTER;
  return rateLimit({
    windowMs,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: disabled,
    passOnStoreError: true, // a DB hiccup must not take the API down
    ...(isProd ? { store: new MongoRateLimitStore(name, windowMs) } : {}),
    handler: (req: Request, res: Response) => {
      const retryAfter = Math.max(1, Math.ceil((((req as Request & { rateLimit?: RateLimitInfo }).rateLimit?.resetTime?.getTime() ?? Date.now()) - Date.now()) / 1000));
      res.status(429).json({ success: false, message, code: "rate_limited", retryAfter });
    },
    ...opts,
  });
};

/** Authenticated limiters key on the user id; anything without a user falls back to the IP. */
const byUser = (req: Request) => req.user?._id?.toString() ?? req.ip ?? "anon";
const DEFAULT = "Too many requests. Please try again later.";

// --- Pre-auth: no user yet, so IP-based (plus the email / token being targeted where that is better) ---
const HOUR = 60 * MIN;
/** Failed logins only: a successful login must not burn the budget. */
export const loginLimiter = make("login", "Too many attempts. Please try again later.", { limit: 5, skipSuccessfulRequests: true });
/** Counts EVERY signup (a successful one creates an account, uploads files and burns bcrypt CPU). Generous: phones share carrier IPs. */
export const signupLimiter = make("signup", "Too many sign-up attempts. Please try again later.", { limit: 20, windowMs: HOUR });
/** Counts every request, successful or not: forgot-password always answers 200, and each one sends an email. */
const emailKey = (req: Request) => String((req.body as { email?: unknown } | undefined)?.email ?? "").trim().toLowerCase().slice(0, 120) || (req.ip ?? "anon");
export const forgotEmailLimiter = make("forgot-email", "Too many reset requests for this email. Please try again later.", { limit: 3, windowMs: HOUR, keyGenerator: emailKey });
export const forgotIpLimiter = make("forgot-ip", "Too many reset requests. Please try again later.", { limit: 20, windowMs: HOUR });
/** Reset-token guessing: counts every attempt. */
export const resetLimiter = make("reset", "Too many attempts. Please try again later.", { limit: 10 });
/**
 * Keyed by the refresh token's id, not the IP: many phones share one carrier IP, and every signed-in app refreshes every
 * 15 minutes. A token is single-use, so 10 per id is already generous. (Garbage tokens fall back to the IP.)
 */
const refreshKey = (req: Request) => {
  const t = (req.body as { refreshToken?: unknown } | undefined)?.refreshToken;
  const jti = typeof t === "string" ? (jwt.decode(t) as { jti?: unknown } | null)?.jti : undefined;
  return typeof jti === "string" ? `jti:${jti}` : (req.ip ?? "anon");
};
export const refreshLimiter = make("refresh", "Too many refresh attempts. Please try again later.", { limit: 10, keyGenerator: refreshKey });
/** Public directory reads (workplace lookup during signup). */
export const generalLimiter = make("general", DEFAULT, { limit: 100 });
/** Cheap IP backstop in front of authenticate, so token-less floods are still bounded. Shared NATs: keep it generous. */
export const backstopLimiter = make("backstop", DEFAULT, { limit: 1000 });

// --- Authenticated: per user id ---
export const authenticatedLimiter = make("authed", DEFAULT, { limit: 200, keyGenerator: byUser });
export const writeLimiter = make("write", DEFAULT, { limit: 50, keyGenerator: byUser });
export const chatLimiter = make("chat", "You're sending messages too fast. Please slow down.", { limit: 30, windowMs: MIN, keyGenerator: byUser });
export const uploadLimiter = make("upload", "Too many uploads. Please try again later.", { limit: 20, keyGenerator: byUser });
export const searchLimiter = make("search", DEFAULT, { limit: 60, windowMs: MIN, keyGenerator: byUser });
export const adminLimiter = make("admin", DEFAULT, { limit: 500, keyGenerator: byUser });
/** Each urgent request pushes to every active purchaser, so creating them is deliberately scarce. */
export const urgentCreateLimiter = make("urgent-create", "You have sent several urgent requests recently. Please wait before sending another.", { limit: 5, windowMs: HOUR, keyGenerator: byUser });
export const paymentLimiter = make("payment", "Too many payment attempts. Please try again later.", { limit: 10, keyGenerator: byUser });

const MUTATIONS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CHAT = /\/messages\/?$/;
const AD_COUNTERS = /^\/ads\/[^/]+\/(click|impression)\/?$/; // fire often by design: general budget, not the write budget
const PAID = /^\/(payment|billing)(\/|$)/; // these routes carry their own paymentLimiter
const DIRECTORIES = /^\/(medicine|company|stockist|purchaser|staff)(\/|$)/;

/**
 * Picks exactly ONE bucket per request so budgets don't double-count (chat would otherwise hit the general cap first).
 * Mount after `authenticate`: it keys on req.user.
 */
export const tieredLimiter: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  const path = (req.baseUrl + req.path).replace(/^\/api/, ""); // full path whichever router we are mounted in
  let limiter: RequestHandler = authenticatedLimiter;
  if (path.startsWith("/admin")) limiter = adminLimiter;
  else if (MUTATIONS.has(req.method)) {
    if (CHAT.test(path)) limiter = req.method === "POST" ? chatLimiter : authenticatedLimiter;
    else if (!AD_COUNTERS.test(path) && !PAID.test(path)) limiter = writeLimiter;
  } else if (req.method === "GET" && DIRECTORIES.test(path)) limiter = searchLimiter;
  limiter(req, res, next);
};
