import { createRequire } from "node:module";
import * as Sentry from "@sentry/node";
import { env, isProd } from "./env.js";

const { version } = createRequire(import.meta.url)("../../package.json") as { version: string };
let enabled = false;

/** No DSN (dev, tests) = nothing initialised, zero overhead. */
export function initSentry() {
  if (!env.SENTRY_DSN || enabled) return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    release: `meditrap-api@${version}`,
    tracesSampleRate: isProd ? 0.2 : 1.0,
    // Never ship credentials or request bodies (passwords, refresh tokens, KYC fields).
    beforeSend(event) {
      if (event.request) {
        delete event.request.cookies;
        delete event.request.data;
        if (event.request.headers) for (const k of Object.keys(event.request.headers)) if (/^(authorization|cookie|x-api-key)$/i.test(k)) delete event.request.headers[k];
      }
      return event;
    },
  });
  enabled = true;
}

/** No-op when Sentry is off. */
export function captureException(error: unknown, context?: { user?: string; path?: string }) {
  if (!enabled) return;
  Sentry.captureException(error, { user: context?.user ? { id: context.user } : undefined, extra: { path: context?.path } });
}
