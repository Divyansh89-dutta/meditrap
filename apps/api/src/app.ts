import compression from "compression";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import hpp from "hpp";
import mongoose from "mongoose";
import * as Sentry from "@sentry/node";
import swaggerUi from "swagger-ui-express";
import { redisStatus } from "./config/redis.js";
import { isDraining } from "./utils/lifecycle.js";
import { env, isProd } from "./config/env.js";
import { openApiDocument } from "./docs/openapi.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { noSqlGuard } from "./middlewares/noSqlGuard.js";
import { rateLimitStoreName } from "./middlewares/rateLimiter.js";
import { requestId } from "./middlewares/requestId.js";
import { requestLogger } from "./middlewares/requestLogger.js";
import { resetPasswordPage } from "./routes/resetPage.js";
import { apiRouter } from "./routes/index.js";
import { billingWebhookRouter } from "./routes/billing.js";
import { webhookRouter } from "./routes/payment.js";

/** Builds the Express app (no listening, no DB connection) so tests can mount it directly. */
export function createApp(): Express {
  const app = express();
  app.set("trust proxy", 1); // Render sits behind one proxy: needed for correct client IPs in rate limits
  app.disable("x-powered-by");
  app.use(requestId); // first: everything after (logs, errors) can quote the request id
  app.use(requestLogger);
  app.use((_req, res, next) => { if (isDraining()) res.setHeader("Connection", "close"); next(); }); // shutting down: tell keep-alive clients to reconnect

  app.get("/health", helmet(), (_req, res) => {
    // Only the database decides the HTTP status (a 503 makes Render restart the service). Redis is a cache with an in-memory
    // fallback: if it is configured but down we report "degraded" and stay 200. No latency probes: this must stay instant.
    const dbUp = mongoose.connection.readyState === 1;
    const redis = redisStatus();
    res.status(dbUp ? 200 : 503).json({
      success: dbUp, status: dbUp && redis !== "down" ? "ok" : "degraded", db: dbUp ? "up" : "down", redis, rateLimitStore: rateLimitStoreName,
      uptime: Math.round(process.uptime()), timestamp: new Date().toISOString(),
    });
  });

  // Swagger UI needs inline scripts, so it gets its own relaxed CSP. Everything else gets the strict defaults.
  app.use("/api/docs", helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(openApiDocument, { customSiteTitle: "Meditrap API" }));
  app.get("/api/openapi.json", (_req, res) => void res.json(openApiDocument));

  app.use(helmet({ frameguard: { action: "deny" } })); // an API is never meant to be framed (helmet's default is SAMEORIGIN)
  app.use(compression({ threshold: 1024 })); // gzip JSON lists; tiny responses are not worth the CPU
  const allowed = new Set(env.FRONTEND_URL.split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean));
  app.use(
    cors({
      // Native apps send no Origin header (allowed). Browsers only from FRONTEND_URL in production.
      origin: (origin, cb) => cb(null, !origin || !isProd || allowed.has(origin)),
      maxAge: 600,
    }),
  );

  app.get("/reset-password", resetPasswordPage); // target of the password-reset email; hands off to the app

  // MUST come before express.json(): the webhook signature is computed over the raw bytes.
  app.use("/api/payment/webhook", webhookRouter);

  app.use(express.json({ limit: "1mb" })); // old app allowed 200MB
  app.use(hpp());
  app.use(noSqlGuard);

  app.use("/api/billing/revenuecat", billingWebhookRouter); // header-authenticated, needs parsed JSON, skips the IP limiter
  app.use("/api", apiRouter);
  app.use(notFoundHandler);
  if (env.SENTRY_DSN) Sentry.setupExpressErrorHandler(app); // before errorHandler: sees the raw error (5xx only)
  app.use(errorHandler);
  return app;
}
