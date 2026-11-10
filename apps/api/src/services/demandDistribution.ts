import type { Types } from "mongoose";
import type { IDemandLine, IInventorySnapshot } from "../models/Demand.js";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

export interface CatalogMedicine { _id: Types.ObjectId; name: string; genericName?: string; stockists: Types.ObjectId[] }
export interface SupplierLite { _id: Types.ObjectId; name: string; phone?: string; medicines: string[] }
export interface LineInput { name: string; qty: number; medicineId?: string }

export interface Distribution {
  lines: IDemandLine[];
  inventory: IInventorySnapshot[];
  /** stockistId -> items that stockist should supply */
  bySupplier: Map<string, { name: string; qty: number }[]>;
  unfulfilled: { name: string; qty: number }[];
}

function matchMedicine(q: string, medicineId: string | undefined, catalog: CatalogMedicine[]): CatalogMedicine | undefined {
  if (medicineId) return catalog.find((m) => String(m._id) === medicineId);
  const exact = catalog.find((m) => norm(m.name) === q || (m.genericName && norm(m.genericName) === q));
  if (exact) return exact;
  // Fuzzy containment only for names >= 4 chars on both sides, so "a" never matches everything.
  // ponytail: in-memory scan of the active catalogue per demand; move to the text index / Atlas Search past ~20k medicines.
  if (q.length < 4) return undefined;
  return catalog.find((m) => {
    const n = norm(m.name);
    return n.length >= 4 && (n.includes(q) || q.includes(n));
  });
}

/** Pure matching: demand lines x catalogue x approved stockists. No I/O so it is trivially testable. */
export function distribute(input: LineInput[], catalog: CatalogMedicine[], suppliers: SupplierLite[]): Distribution {
  const supplierById = new Map(suppliers.map((s) => [String(s._id), s]));
  const supplierItems = suppliers.map((s) => ({ s, items: new Set(s.medicines.map(norm)) }));
  const lines: IDemandLine[] = [];
  const inventory: IInventorySnapshot[] = [];
  const bySupplier = new Map<string, { name: string; qty: number }[]>();
  const unfulfilled: { name: string; qty: number }[] = [];

  for (const l of input) {
    const q = norm(l.name);
    const med = matchMedicine(q, l.medicineId, catalog);
    const ids = new Set<string>();
    for (const id of med?.stockists ?? []) if (supplierById.has(String(id))) ids.add(String(id));
    const keys = [q, med ? norm(med.name) : ""].filter(Boolean);
    for (const { s, items } of supplierItems) if (keys.some((k) => items.has(k))) ids.add(String(s._id));

    const chosen = [...ids].map((id) => supplierById.get(id)!);
    lines.push({
      name: l.name, qty: l.qty,
      matchedMedicineId: med?._id ?? null, matchedMedicineName: med?.name ?? null,
      assignedStockistIds: chosen.map((s) => s._id), assignedStockistNames: chosen.map((s) => s.name),
      status: chosen.length ? "assigned" : med ? "matched" : "unmatched",
    });
    inventory.push({
      medicineId: med?._id ?? null, medicineName: med?.name, requestedAs: l.name,
      stockists: chosen.map((s) => ({ id: s._id, name: s.name, phone: s.phone })),
    });
    if (!chosen.length) unfulfilled.push({ name: l.name, qty: l.qty });
    for (const s of chosen) {
      const k = String(s._id);
      bySupplier.set(k, [...(bySupplier.get(k) ?? []), { name: l.name, qty: l.qty }]);
    }
  }
  return { lines, inventory, bySupplier, unfulfilled };
}
