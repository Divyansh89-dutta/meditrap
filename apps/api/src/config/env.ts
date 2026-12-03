import "dotenv/config";
import { z } from "zod";

/** `KEY=` (copied from .env.example, or a blank value on the host) means "not set", not "invalid". */
/** A plain x.y.z version, blank = unset. */
const optionalVersion = z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^\d+\.\d+\.\d+$/, "must look like 1.2.3").optional());
const optionalInDev = z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional());

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGO_URI: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be >= 32 chars"),
    JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be >= 32 chars"),
    JWT_ACCESS_TTL: z.string().default("15m"),
    JWT_REFRESH_TTL: z.string().default("7d"),
    RAZORPAY_KEY_ID: optionalInDev,
    RAZORPAY_KEY_SECRET: optionalInDev,
    RAZORPAY_WEBHOOK_SECRET: optionalInDev,
    /** RevenueCat: webhook Authorization header value, and the secret REST key used to verify purchases server-side. */
    REVENUECAT_WEBHOOK_AUTH: optionalInDev,
    REVENUECAT_SECRET_KEY: optionalInDev,
    CLOUDINARY_CLOUD_NAME: optionalInDev,
    CLOUDINARY_API_KEY: optionalInDev,
    CLOUDINARY_API_SECRET: optionalInDev,
    SMTP_HOST: optionalInDev,
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_USER: optionalInDev,
    SMTP_PASS: optionalInDev,
    FRONTEND_URL: z.string().default(""),
    /** This API's own public base URL (https://…, no trailing slash). The password-reset email links to `<PUBLIC_URL>/reset-password`. */
    PUBLIC_URL: optionalInDev,
    /** Set by scheduled jobs (render.yaml cron services): they need the database and little else, so the full production checklist is skipped. */
    MEDITRAP_JOB: optionalInDev,
    /** Crash reporting. Unset = Sentry fully off. */
    SENTRY_DSN: optionalInDev,
    /** Oldest app version still allowed to run (older ones are asked to update), and the newest published one. Default 1.0.0. */
    APP_MIN_VERSION: optionalVersion,
    APP_LATEST_VERSION: optionalVersion,
    /** Store pages the app opens for an update. The iOS one has no default: it needs your App Store id. */
    APP_STORE_URL_IOS: optionalInDev,
    APP_STORE_URL_ANDROID: optionalInDev,
    /** Optional shared cache (redis:// or rediss://). Unset = per-process in-memory cache. Never required, even in production. */
    REDIS_URL: optionalInDev,
    /** Expo push: only needed if you enabled "Enhanced Security for Push Notifications" in your Expo account. */
    EXPO_ACCESS_TOKEN: optionalInDev,
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV !== "production" || v.MEDITRAP_JOB) return;
    const required = [
      "REVENUECAT_WEBHOOK_AUTH", "REVENUECAT_SECRET_KEY",
      "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET",
      "SMTP_HOST", "SMTP_USER", "SMTP_PASS", "PUBLIC_URL",
    ] as const;
    for (const k of required) {
      if (!v[k]) ctx.addIssue({ code: "custom", path: [k], message: `${k} is required in production` });
    }
  });

/** Exported so tests can check what a given set of variables does (e.g. a copy of .env.example). */
export function parseEnv(source: Record<string, string | undefined>) {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment:\n${msg}`);
  }
  return parsed.data;
}

export const env = parseEnv(process.env);
export const isProd = env.NODE_ENV === "production";

/** Throws a clear error when an optional integration is used without config. */
export function need<K extends keyof typeof env>(key: K): NonNullable<(typeof env)[K]> {
  const v = env[key];
  if (v === undefined || v === "") throw new Error(`${String(key)} is not configured`);
  return v as NonNullable<(typeof env)[K]>;
}
