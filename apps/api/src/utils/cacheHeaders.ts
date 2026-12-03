import type { RequestHandler } from "express";

/**
 * Cache-Control for read-only GETs. `private` (every route is behind auth: no shared/CDN caches) and
 * `Vary: Authorization` (a phone's HTTP cache must not hand one account's response to the next account that signs in).
 *
 * Admins always get `no-store` unless `admins` is set: they create and edit these very lists, and a cached read would
 * make their own change look like it didn't happen. `swr` (stale-while-revalidate) is off by default: several
 * responses carry signed media URLs that expire, so serving a stale copy can hand out dead links.
 */
export function cacheControl(maxAgeSec: number, opts: { swr?: number; admins?: boolean } = {}): RequestHandler {
  const value = `private, max-age=${maxAgeSec}${opts.swr ? `, stale-while-revalidate=${opts.swr}` : ""}`;
  return (req, res, next) => {
    res.vary("Authorization");
    res.set("Cache-Control", req.user?.role === "admin" && !opts.admins ? "no-store" : value);
    next();
  };
}
