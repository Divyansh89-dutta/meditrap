import { env } from "../config/env.js";
import { Medicine } from "../models/Medicine.js";
import { Stockist } from "../models/Stockist.js";

/**
 * What demand distribution matches against: the active medicines and the approved stockists. Loading both on every
 * demand is O(catalogue) per request, so the result is shared for a short time. Writers call `bustCatalog()`;
 * the TTL only covers writes made by another server instance. Off in tests (unless CATALOG_CACHE_IN_TEST), which write straight to the database.
 *
 * ponytail: a per-process cache. With several instances a change can take up to 30 s to reach the others.
 */
const ttl = () => (env.NODE_ENV === "test" && !process.env.CATALOG_CACHE_IN_TEST ? 0 : 30_000);

const load = () =>
  Promise.all([
    Medicine.find({ active: true }).select("name genericName stockists").lean(),
    Stockist.find({ status: "approved", approved: true }).select("name phone medicines").lean(),
  ]);
type Catalog = Awaited<ReturnType<typeof load>>;

let cached: { at: number; value: Promise<Catalog> } | undefined;

export function getCatalog(): Promise<Catalog> {
  if (cached && Date.now() - cached.at < ttl()) return cached.value;
  const value = load();
  cached = { at: Date.now(), value };
  value.catch(() => { if (cached?.value === value) cached = undefined; }); // never cache a failure
  return value;
}

export const bustCatalog = () => { cached = undefined; };
