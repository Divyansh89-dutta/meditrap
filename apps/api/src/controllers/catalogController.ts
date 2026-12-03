import type { Request, Response } from "express";
import { Company } from "../models/Company.js";
import { Medicine } from "../models/Medicine.js";
import { Stockist } from "../models/Stockist.js";
import { medicineSearchFilter } from "../services/medicineSearch.js";
import { bustCatalog, bustCompanies } from "../services/catalogCache.js";
import { cacheGet, cacheSet } from "../services/cache.js";
import { audit } from "../utils/audit.js";
import { notFound } from "../utils/errors.js";
import { containsRx, paged } from "../utils/pagination.js";

const isAdminReq = (req: Request) => req.user?.role === "admin";
const idOf = (req: Request) => (req.params as { id: string }).id;
type Q = { page: number; limit: number; search?: string; company?: string; category?: string; includeInactive?: boolean };

/** Resolves stockist ids to their approved docs so the denormalised names stay correct. */
async function stockistNames(ids: unknown[] | undefined) {
  if (!ids?.length) return { ids: [], names: [] as string[] };
  const docs = await Stockist.find({ _id: { $in: ids }, status: "approved" }).select("name").lean();
  return { ids: docs.map((d) => d._id), names: docs.map((d) => d.name) };
}

// ---------- medicines ----------
export async function listMedicines(req: Request, res: Response) {
  const q = req.query as unknown as Q;
  const key = `medicines:${JSON.stringify([q, isAdminReq(req)])}`; // everything that changes the answer, including who is asking
  const hit = await cacheGet(key);
  if (hit) return void res.json(hit);
  const filter: Record<string, unknown> = {};
  if (!(q.includeInactive && isAdminReq(req))) filter.active = true;
  if (q.company) filter.company = q.company;
  if (q.category) filter.category = containsRx(q.category);
  const where = q.search ? await medicineSearchFilter(q.search, filter) : filter;
  const result = await paged(Medicine, where, { page: q.page, limit: q.limit, sort: { name: 1 } });
  await cacheSet(key, result, 60);
  res.json(result);
}

export async function createMedicine(req: Request, res: Response) {
  const b = req.body as { company?: string; stockists?: string[] } & Record<string, unknown>;
  const company = b.company ? await Company.findById(b.company).select("name") : null;
  if (b.company && !company) throw notFound("Company not found");
  const s = await stockistNames(b.stockists);
  const doc = await Medicine.create({ ...b, company: company?._id, companyName: company?.name, stockists: s.ids, stockistNames: s.names });
  void bustCatalog();
  audit(req, "create", { id: doc._id, model: "Medicine" });
  res.status(201).json({ success: true, data: doc });
}

export async function updateMedicine(req: Request, res: Response) {
  const b = req.body as { company?: string; stockists?: string[] } & Record<string, unknown>;
  const patch: Record<string, unknown> = { ...b };
  // findByIdAndUpdate skips the model hooks: keep the indexed search copies in step by hand
  if (typeof b.name === "string") patch.nameLower = b.name.trim().toLowerCase();
  if (typeof b.genericName === "string") patch.genericLower = b.genericName.trim().toLowerCase();
  if (b.company) {
    const company = await Company.findById(b.company).select("name");
    if (!company) throw notFound("Company not found");
    patch.companyName = company.name;
  }
  if (b.stockists) {
    const s = await stockistNames(b.stockists);
    patch.stockists = s.ids;
    patch.stockistNames = s.names;
  }
  const doc = await Medicine.findByIdAndUpdate(idOf(req), patch, { new: true, runValidators: true });
  if (!doc) throw notFound("Medicine not found");
  void bustCatalog();
  audit(req, "update", { id: doc._id, model: "Medicine" });
  res.json({ success: true, data: doc });
}

export async function deleteMedicine(req: Request, res: Response) {
  const doc = await Medicine.findByIdAndUpdate(idOf(req), { active: false }, { new: true }); // soft delete
  if (!doc) throw notFound("Medicine not found");
  void bustCatalog();
  audit(req, "delete", { id: doc._id, model: "Medicine" });
  res.json({ success: true, message: "Medicine deactivated" });
}

// ---------- companies ----------
export async function listCompanies(req: Request, res: Response) {
  const q = req.query as unknown as Q;
  const key = `companies:${JSON.stringify([q, isAdminReq(req)])}`;
  const hit = await cacheGet(key);
  if (hit) return void res.json(hit);
  const filter: Record<string, unknown> = {};
  if (!(q.includeInactive && isAdminReq(req))) filter.active = true;
  if (q.search) filter.name = containsRx(q.search);
  const result = await paged(Company, filter, { page: q.page, limit: q.limit, sort: { name: 1 } });
  await cacheSet(key, result, 120);
  res.json(result);
}

export async function createCompany(req: Request, res: Response) {
  const b = req.body as { stockists?: string[] } & Record<string, unknown>;
  const s = await stockistNames(b.stockists);
  const doc = await Company.create({ ...b, stockists: s.ids, stockistNames: s.names });
  void bustCompanies();
  audit(req, "create", { id: doc._id, model: "Company" });
  res.status(201).json({ success: true, data: doc });
}

export async function updateCompany(req: Request, res: Response) {
  const b = req.body as { name?: string; stockists?: string[] } & Record<string, unknown>;
  const patch: Record<string, unknown> = { ...b };
  if (b.stockists) {
    const s = await stockistNames(b.stockists);
    patch.stockists = s.ids;
    patch.stockistNames = s.names;
  }
  const doc = await Company.findByIdAndUpdate(idOf(req), patch, { new: true, runValidators: true });
  if (!doc) throw notFound("Company not found");
  if (b.name) await Medicine.updateMany({ company: doc._id }, { companyName: doc.name }); // keep denormalised name in sync
  void bustCompanies();
  audit(req, "update", { id: doc._id, model: "Company" });
  res.json({ success: true, data: doc });
}

export async function deleteCompany(req: Request, res: Response) {
  const doc = await Company.findByIdAndUpdate(idOf(req), { active: false }, { new: true });
  if (!doc) throw notFound("Company not found");
  void bustCompanies();
  audit(req, "delete", { id: doc._id, model: "Company" });
  res.json({ success: true, message: "Company deactivated" });
}
