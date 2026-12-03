import mongoose from "mongoose";
import { PushTicket } from "../models/PushTicket.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { RATE_LIMIT_COLLECTION } from "../utils/rateLimitStore.js";

/**
 * Periodic housekeeping (daily cron). MongoDB's own TTL indexes already cover all three collections, but its sweeper
 * runs about once a minute and can lag under load; this makes the cleanup explicit and countable.
 */
export async function runCleanup(now = new Date()): Promise<{ refreshTokens: number; pushTickets: number; rateLimits: number }> {
  const refreshTokens = (await RefreshToken.deleteMany({ expiresAt: { $lt: now } })).deletedCount;
  console.log(`[cleanup] deleted ${refreshTokens} expired refresh tokens`);

  // Receipts are checked within about 30 minutes; a ticket older than 48 h will never resolve.
  const pushTickets = (await PushTicket.deleteMany({ createdAt: { $lt: new Date(now.getTime() - 48 * 3_600_000) } })).deletedCount;
  console.log(`[cleanup] deleted ${pushTickets} stale push tickets`);

  const rateLimits = (await mongoose.connection.collection(RATE_LIMIT_COLLECTION).deleteMany({ expiresAt: { $lt: now } })).deletedCount;
  console.log(`[cleanup] deleted ${rateLimits} expired rate-limit rows`);

  return { refreshTokens, pushTickets, rateLimits };
}
