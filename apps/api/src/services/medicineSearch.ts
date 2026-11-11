import { Medicine } from "../models/Medicine.js";
import { escapeRegex } from "../utils/pagination.js";

/**
 * Filter for "medicines matching what the user typed".
 * Type-ahead is almost always a prefix of the brand or generic name, which the lower-cased, indexed copies answer with
 * an index range scan. If nothing starts with the text (e.g. "650"), fall back to the old contains-search, which reads
 * every document but is rare. `base` narrows both (e.g. `{ active: true }`).
 */
export async function medicineSearchFilter(term: string, base: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const t = term.trim().toLowerCase();
  const prefix = new RegExp(`^${escapeRegex(t)}`);
  const byPrefix = { ...base, $or: [{ nameLower: prefix }, { genericLower: prefix }] };
  if (await Medicine.exists(byPrefix)) return byPrefix;
  const anywhere = new RegExp(escapeRegex(t), "i");
  return { ...base, $or: [{ name: anywhere }, { genericName: anywhere }] };
}

/** One-off for rows written before the search copies existed. Safe to run on every start. */
export async function backfillMedicineSearch() {
  await Medicine.updateMany({ nameLower: { $exists: false } }, [
    { $set: { nameLower: { $toLower: "$name" }, genericLower: { $toLower: { $ifNull: ["$genericName", ""] } } } },
  ]);
}
