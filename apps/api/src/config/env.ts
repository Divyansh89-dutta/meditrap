import "dotenv/config";
import { z } from "zod";

const optionalInDev = z.string().min(1).optional();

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
    /** Crash reporting. Unset = Sentry fully off. */
    SENTRY_DSN: optionalInDev,
    /** Expo push: only needed if you enabled "Enhanced Security for Push Notifications" in your Expo account. */
    EXPO_ACCESS_TOKEN: optionalInDev,
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV !== "production") return;
    const required = [
      "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "REVENUECAT_WEBHOOK_AUTH", "REVENUECAT_SECRET_KEY",
      "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET",
      "SMTP_HOST", "SMTP_USER", "SMTP_PASS",
    ] as const;
    for (const k of required) {
      if (!v[k]) ctx.addIssue({ code: "custom", path: [k], message: `${k} is required in production` });
    }
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid environment:\n${msg}`);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === "production";

/** Throws a clear error when an optional integration is used without config. */
export function need<K extends keyof typeof env>(key: K): NonNullable<(typeof env)[K]> {
  const v = env[key];
  if (v === undefined || v === "") throw new Error(`${String(key)} is not configured`);
  return v as NonNullable<(typeof env)[K]>;
}
