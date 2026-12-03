import { randomUUID } from "node:crypto";
import type { Redis } from "ioredis";
import { getRedis } from "../config/redis.js";

/**
 * Optional Redis layer under wsManager so several API instances behave like one: broadcasts reach sockets on every
 * instance, and "is this user looking at this chat?" (used to skip a redundant push) is answered across instances.
 * Without REDIS_URL, or while Redis is down, none of this runs and each instance serves its own sockets as before:
 * every function here swallows Redis errors, because chat must never depend on the cache.
 */
export const instanceId = randomUUID();

export type BusMessage =
  | { kind: "room"; room: string; payload: unknown }
  | { kind: "user"; userId: string; payload: unknown }
  | { kind: "disconnect"; userId: string };

const CHANNEL = "ws:bus";
let sub: Redis | null = null;

/** Starts listening for what OTHER instances publish. No-op without Redis. */
export function startBus(deliver: (m: BusMessage) => void): void {
  const r = getRedis();
  if (!r || sub) return;
  // A subscriber connection cannot run normal commands, so it gets its own; unlike the main client it may queue while
  // connecting, and it re-subscribes by itself after a reconnect.
  sub = r.duplicate({ lazyConnect: false, enableOfflineQueue: true, commandTimeout: undefined, maxRetriesPerRequest: null });
  sub.on("error", () => undefined); // the main client already logs connection problems
  sub.on("message", (_channel: string, raw: string) => {
    try {
      const m = JSON.parse(raw) as BusMessage & { origin: string };
      if (m.origin !== instanceId) deliver(m); // our own messages were delivered locally before they were published
    } catch { /* ignore malformed */ }
  });
  sub.subscribe(CHANNEL).catch(() => undefined);
}

export function stopBus(): void {
  if (!sub) return;
  sub.unsubscribe().catch(() => undefined);
  sub.disconnect();
  sub = null;
}

export function publish(m: BusMessage): void {
  const r = getRedis();
  if (r) void Promise.resolve(r.publish(CHANNEL, JSON.stringify({ ...m, origin: instanceId }))).catch(() => undefined);
}

// ---- presence: who is looking at which chat, on any instance ----------------------------------------------------
// One sorted set per (room, user); members are instance ids scored by "alive until". An instance that dies simply stops
// refreshing, so its entries go stale on their own instead of blocking pushes forever.
const PRESENCE_TTL_MS = 90_000;
const presenceKey = (room: string, userId: string) => `ws:in:${room}:${userId}`;

export function markPresent(room: string, userId: string): void {
  const r = getRedis();
  if (!r) return;
  const key = presenceKey(room, userId);
  void Promise.resolve(Promise.all([r.zadd(key, Date.now() + PRESENCE_TTL_MS, instanceId), r.expire(key, 300)])).catch(() => undefined);
}

export function markAbsent(room: string, userId: string): void {
  const r = getRedis();
  if (r) void Promise.resolve(r.zrem(presenceKey(room, userId), instanceId)).catch(() => undefined);
}

/** True if a DIFFERENT instance has a live socket of this user in this room. Redis trouble = false (a push is sent). */
export async function isPresentElsewhere(room: string, userId: string): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    const now = Date.now();
    const live = await r.zrangebyscore(presenceKey(room, userId), now, "+inf");
    return live.some((id) => id !== instanceId);
  } catch {
    return false;
  }
}
