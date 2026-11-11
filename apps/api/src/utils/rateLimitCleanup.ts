import mongoose from "mongoose";
import { RATE_LIMIT_COLLECTION } from "./rateLimitStore.js";

/** TTL index: MongoDB deletes a counter once its window has ended (expireAfterSeconds 0 = at `expiresAt`). Idempotent. */
export const ensureRateLimitIndex = () =>
  mongoose.connection.collection(RATE_LIMIT_COLLECTION).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "rateLimits_ttl" });
