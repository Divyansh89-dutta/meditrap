import { Redis } from "ioredis";
import { env } from "./env.js";

/**
 * Optional shared cache connection. Never required: without REDIS_URL, or when Redis is down, callers fall back to
 * the in-memory cache or just read MongoDB. MongoDB stays the source of truth.
 */
let client: Redis | null = null;
let testClient: Redis | null | undefined;

export function getRedis(): Redis | null {
  if (testClient !== undefined) return testClient;
  if (!env.REDIS_URL) return null;
  client ??= new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false, // while disconnected, commands fail at once instead of piling up and slowing every request
    commandTimeout: 500,
    retryStrategy: (times) => Math.min(times * 500, 5_000), // keep trying in the background; a restart of Redis heals itself
  });
  return client;
}

/** For /health: "not_configured" without REDIS_URL, otherwise whether the connection is ready right now. */
export function redisStatus(): "up" | "down" | "not_configured" {
  const r = getRedis();
  return !r ? "not_configured" : r.status === "ready" ? "up" : "down";
}

export async function connectRedis(): Promise<void> {
  const r = getRedis();
  if (!r) return;
  r.on("error", (e) => console.error("[redis] error:", e.message));
  r.on("ready", () => console.log("[redis] ready"));
  try {
    await r.connect();
  } catch (e) {
    // Not fatal: the API runs without the cache, and ioredis keeps retrying in the background.
    console.warn("[redis] could not connect, running without the shared cache:", (e as Error).message);
  }
}

export async function disconnectRedis(): Promise<void> {
  if (!client) return;
  await client.quit().catch(() => client?.disconnect());
  client = null;
}

/** Test seam: inject a fake client (or `null` to force "no Redis"). `undefined` restores normal behaviour. */
export const __setRedisForTests = (r: unknown) => { testClient = r as Redis | null | undefined; };
