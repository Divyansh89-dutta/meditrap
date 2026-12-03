import { Medicine } from "../models/Medicine.js";
import { Stockist } from "../models/Stockist.js";
import { cacheDel, cacheGet, cacheSet } from "./cache.js";

/**
 * What demand distribution matches against: the active medicines and the approved stockists. Loading both on every
 * demand is O(catalogue) per request, so the result is cached (Redis when configured, else in memory) for a minute.
 * Writers call `bustCatalog()`; the TTL covers a bust that could not reach the cache (Redis down).
 */
const KEY = "catalog:active";
const TTL_SEC = 60;

const load = () =>
  Promise.all([
    Medicine.find({ active: true }).select("name genericName stockists").lean(),
    Stockist.find({ status: "approved", approved: true }).select("name phone medicines").lean(),
  ]);
type Catalog = Awaited<ReturnType<typeof load>>;

let inflight: Promise<Catalog> | undefined;

export async function getCatalog(): Promise<Catalog> {
  const hit = await cacheGet<Catalog>(KEY);
  if (hit) return hit;
  // Concurrent misses in this process share one database load.
  inflight ??= load().then(async (fresh) => { await cacheSet(KEY, fresh, TTL_SEC); return fresh; }).finally(() => { inflight = undefined; });
  return inflight;
}

/** Medicine / stockist writes: drop the matching catalogue and every cached medicine and stockist list. */
export const bustCatalog = async (): Promise<void> => { await Promise.all([KEY, "medicines:*", "stockists:*"].map(cacheDel)); };
/** Company writes (a rename also changes the company name shown on medicines). */
export const bustCompanies = async (): Promise<void> => { await Promise.all(["companies:*", "medicines:*"].map(cacheDel)); };
