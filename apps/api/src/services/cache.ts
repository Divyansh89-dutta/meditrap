import { env } from "../config/env.js";
import { getRedis } from "../config/redis.js";

/**
 * JSON cache for hot read endpoints. Redis when REDIS_URL is set (shared by instances, survives restarts), otherwise a
 * bounded in-memory map. A Redis error is just a cache miss: it can slow nothing down and never fails a request.
 * Off in tests (they write straight to the database) unless CACHE_IN_TEST is set.
 *
 * Keys must include everything that changes the response (role, filters). Never cache per-user data here.
 */
const enabled = () => env.NODE_ENV !== "test" || !!process.env.CACHE_IN_TEST;

const MAX_MEM_ENTRIES = 500; // search strings make the key space unbounded; keep the fallback bounded
const mem = new Map<string, { data: string; exp: number }>();

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!enabled()) return null;
  const r = getRedis();
  if (r) {
    try {
      const v = await r.get(key);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null; // Redis down or slow: miss
    }
  }
  const e = mem.get(key);
  if (!e || e.exp < Date.now()) { mem.delete(key); return null; }
  return JSON.parse(e.data) as T;
}

export async function cacheSet(key: string, data: unknown, ttlSec: number): Promise<void> {
  if (!enabled()) return;
  const json = JSON.stringify(data);
  const r = getRedis();
  if (r) {
    await r.set(key, json, "EX", ttlSec).catch(() => undefined);
    return;
  }
  if (mem.size >= MAX_MEM_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of mem) if (v.exp < now) mem.delete(k);
    while (mem.size >= MAX_MEM_ENTRIES) mem.delete(mem.keys().next().value as string); // still full: drop the oldest
  }
  mem.set(key, { data: json, exp: Date.now() + ttlSec * 1000 });
}

/** Deletes a key, or every key with a prefix when the pattern ends in `*`. Redis uses SCAN (KEYS would block it). */
export async function cacheDel(pattern: string): Promise<void> {
  const prefix = pattern.endsWith("*") ? pattern.slice(0, -1) : null;
  const r = getRedis();
  if (r) {
    try {
      if (prefix === null) { await r.del(pattern); return; }
      const stream = r.scanStream({ match: `${prefix}*`, count: 200 });
      for await (const keys of stream as AsyncIterable<string[]>) if (keys.length) await r.del(...keys);
    } catch { /* Redis down: entries expire on their own within their TTL */ }
    return;
  }
  if (prefix === null) mem.delete(pattern);
  else for (const k of [...mem.keys()]) if (k.startsWith(prefix)) mem.delete(k);
}

/** Drops the in-memory fallback (tests). */
export const cacheFlush = () => mem.clear();
