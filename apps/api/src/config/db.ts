import mongoose from "mongoose";
import { env } from "./env.js";

mongoose.set("strictQuery", true);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function connectDB(retries = 5, baseDelayMs = 1000): Promise<typeof mongoose> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10_000 });
    } catch (err) {
      if (attempt >= retries) throw err;
      const delay = baseDelayMs * 2 ** (attempt - 1);
      console.warn(`[db] connect attempt ${attempt}/${retries} failed, retrying in ${delay}ms`);
      await sleep(delay);
    }
  }
}

export const disconnectDB = () => mongoose.disconnect();
