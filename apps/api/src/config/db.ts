import mongoose from "mongoose";
import { env } from "./env.js";

mongoose.set("strictQuery", true);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function connectDB(retries = 5, baseDelayMs = 1000): Promise<typeof mongoose> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await mongoose.connect(env.MONGO_URI, {
        serverSelectionTimeoutMS: 10_000,
        maxPoolSize: 20, // driver default is 100; a small instance needs far fewer, and every instance multiplies the Atlas connection count
        heartbeatFrequencyMS: 10_000, // notice an Atlas failover sooner
        retryWrites: true,
        w: "majority",
      });
    } catch (err) {
      if (attempt >= retries) throw err;
      const delay = baseDelayMs * 2 ** (attempt - 1);
      console.warn(`[db] connect attempt ${attempt}/${retries} failed, retrying in ${delay}ms`);
      await sleep(delay);
    }
  }
}

/**
 * Waits for every model's indexes to exist. Several rules rely on unique indexes as locks (payment order ids, webhook
 * event ids, ...), and Mongoose builds them in the background, so without this the first requests after a cold start
 * could slip past a lock that is not there yet. Unlike syncIndexes(), this never drops anything.
 */
export const ensureIndexes = () => Promise.all(Object.values(mongoose.models).map((m) => m.init())).then(() => undefined);

export const disconnectDB = () => mongoose.disconnect();
