import type { ClientRateLimitInfo, Store } from "express-rate-limit";
import mongoose from "mongoose";

export const RATE_LIMIT_COLLECTION = "rateLimits";

/**
 * express-rate-limit store on the app's existing mongoose connection (the `rate-limit-mongo` package opens its own
 * connection and targets the legacy store API). One atomic upsert per hit; a TTL index on `expiresAt` removes old rows.
 */
export class MongoRateLimitStore implements Store {
  constructor(private readonly keyPrefix: string, private readonly windowMs: number) {}

  private col = () => mongoose.connection.collection<{ _id: string; hits: number; expiresAt: Date }>(RATE_LIMIT_COLLECTION);
  private id = (key: string) => `${this.keyPrefix}:${key}`;

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const now = new Date();
    const fresh = new Date(now.getTime() + this.windowMs);
    const expired = { $lte: [{ $ifNull: ["$expiresAt", new Date(0)] }, now] };
    // Pipeline update: if the window is over, start a new one; otherwise count up. Atomic per key.
    const doc = await this.col().findOneAndUpdate(
      { _id: this.id(key) },
      [{ $set: {
        hits: { $cond: [expired, 1, { $add: [{ $ifNull: ["$hits", 0] }, 1] }] },
        expiresAt: { $cond: [expired, fresh, "$expiresAt"] },
      } }],
      { upsert: true, returnDocument: "after" },
    );
    return { totalHits: doc!.hits, resetTime: doc!.expiresAt };
  }

  async decrement(key: string) {
    await this.col().updateOne({ _id: this.id(key), hits: { $gt: 0 } }, { $inc: { hits: -1 } });
  }

  async resetKey(key: string) {
    await this.col().deleteOne({ _id: this.id(key) });
  }
}
