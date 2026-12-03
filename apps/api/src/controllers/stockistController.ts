import type { Request, Response } from "express";
import { Company } from "../models/Company.js";
import { Medicine } from "../models/Medicine.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { Stockist } from "../models/Stockist.js";
import { medicineSearchFilter } from "../services/medicineSearch.js";
import { bustCatalog } from "../services/catalogCache.js";
import { sendToUser } from "../services/pushService.js";
import { cacheGet, cacheSet } from "../services/cache.js";
import { audit } from "../utils/audit.js";
import { badRequest, forbidden, notFound } from "../utils/errors.js";
import { containsRx, paged } from "../utils/pagination.js";
import { hashPassword } from "../utils/password.js";
import { STOCKIST_SELF_FIELDS } from "../validators/business.js";

const idOf = (req: Request) => (req.params as { id: string }).id;
const isAdminReq = (req: Request) => req.user?.role === "admin";
const PUBLIC_FIELDS = "name contactPerson phone address.city address.state companyNames profileImageUrl";

export async function listStockists(req: Request, res: Response) {
  const q = req.query as unknown as { page: number; limit: number; search?: string; status?: string; medicine?: string; city?: string };
  const admin = isAdminReq(req);
  // Admins see pending and declined stockists and change the list constantly: only the public (approved) view is cached.
  const key = admin ? null : `stockists:${JSON.stringify(q)}`;
  const hit = key ? await cacheGet(key) : null;
  if (hit) return void res.json(hit);
  const filter: Record<string, unknown> = admin ? (q.status ? { status: q.status } : {}) : { status: "approved", approved: true };
  const and: Record<string, unknown>[] = [];
  if (q.search) and.push({ $or: [{ name: containsRx(q.search) }, { contactPerson: containsRx(q.search) }] });
  if (q.city) and.push({ "address.city": containsRx(q.city) });
  if (q.medicine) {
    const rx = containsRx(q.medicine);
    const meds = await Medicine.find(await medicineSearchFilter(q.medicine, { active: true })).select("stockists").lean();
    const ids = [...new Set(meds.flatMap((m) => m.stockists.map(String)))];
    and.push({ $or: [{ _id: { $in: ids } }, { medicines: rx }] });
  }
  if (and.length) filter.$and = and;
  const result = await paged(Stockist, filter, { page: q.page, limit: q.limit, sort: { name: 1 }, ...(!admin && { select: PUBLIC_FIELDS }) });
  if (key) await cacheSet(key, result, 60);
  res.json(result);
}

export async function getStockist(req: Request, res: Response) {
  const admin = isAdminReq(req);
  const self = String(req.user!._id) === idOf(req);
  const doc = await Stockist.findById(idOf(req)).select(admin || self ? "" : `${PUBLIC_FIELDS} medicines status approved`);
  // Unapproved stockists are invisible to everyone except admin and themselves.
  if (!doc || (!admin && !self && doc.status !== "approved")) throw notFound("Stockist not found");
  res.json({ success: true, data: doc });
}

export async function createStockist(req: Request, res: Response) {
  const b = req.body as { name: string; contactPerson?: string; phone: string; email: string; password: string; licenseNumber: string; street?: string; city: string; state: string; pincode?: string };
  const doc = await Stockist.create({
    name: b.name, contactPerson: b.contactPerson, phone: b.phone, email: b.email, licenseNumber: b.licenseNumber,
    password: await hashPassword(b.password),
    address: { street: b.street, city: b.city, state: b.state, pincode: b.pincode },
    approved: true, status: "approved", approvedAt: new Date(), approvedBy: req.user!._id, // admin-created = pre-approved
  });
  void bustCatalog();
  audit(req, "create", { id: doc._id, model: "Stockist" });
  res.status(201).json({ success: true, data: doc });
}

export async function updateStockist(req: Request, res: Response) {
  const admin = isAdminReq(req);
  if (!admin && String(req.user!._id) !== idOf(req)) throw forbidden();
  const body = req.body as Record<string, unknown>;
  const patch = admin ? { ...body } : Object.fromEntries(STOCKIST_SELF_FIELDS.filter((k) => k in body).map((k) => [k, body[k]]));
  if (!Object.keys(patch).length) throw badRequest("No editable fields provided");
  if (patch.companies) {
    const cs = await Company.find({ _id: { $in: patch.companies as string[] } }).select("name").lean();
    patch.companies = cs.map((c) => c._id);
    patch.companyNames = cs.map((c) => c.name);
  }
  if (patch.address) {
    const a = patch.address as Record<string, unknown>;
    delete patch.address;
    for (const [k, v] of Object.entries(a)) patch[`address.${k}`] = v;
  }
  const doc = await Stockist.findByIdAndUpdate(idOf(req), patch, { new: true, runValidators: true });
  if (!doc) throw notFound("Stockist not found");
  void bustCatalog(); // medicines / name changes affect matching
  if (admin) audit(req, "update", { id: doc._id, model: "Stockist" });
  res.json({ success: true, data: doc });
}

export async function approveStockist(req: Request, res: Response) {
  const doc = await Stockist.findByIdAndUpdate(
    idOf(req),
    { approved: true, declined: false, status: "approved", approvedAt: new Date(), approvedBy: req.user!._id, $unset: { declinedAt: 1 } },
    { new: true },
  );
  if (!doc) throw notFound("Stockist not found");
  void sendToUser(doc._id, "stockist", "Account approved", "Your Meditrap account is active. You can now receive demands.", { type: "account" });
  void bustCatalog();
  audit(req, "approve", { id: doc._id, model: "Stockist" });
  res.json({ success: true, data: doc });
}

export async function declineStockist(req: Request, res: Response) {
  const doc = await Stockist.findByIdAndUpdate(
    idOf(req), { approved: false, declined: true, status: "declined", declinedAt: new Date() }, { new: true },
  );
  if (!doc) throw notFound("Stockist not found");
  await RefreshToken.updateMany({ userId: doc._id, revokedAt: null }, { revokedAt: new Date() });
  void sendToUser(doc._id, "stockist", "Account not approved", "Your account could not be approved. Contact support for details.", { type: "account" });
  void bustCatalog();
  audit(req, "decline", { id: doc._id, model: "Stockist" });
  res.json({ success: true, data: doc });
}

export async function deleteStockist(req: Request, res: Response) {
  const doc = await Stockist.findByIdAndDelete(idOf(req));
  if (!doc) throw notFound("Stockist not found");
  await Promise.all([
    Medicine.updateMany({ stockists: doc._id }, { $pull: { stockists: doc._id, stockistNames: doc.name } }),
    Company.updateMany({ stockists: doc._id }, { $pull: { stockists: doc._id, stockistNames: doc.name } }),
    RefreshToken.updateMany({ userId: doc._id, revokedAt: null }, { revokedAt: new Date() }),
  ]);
  void bustCatalog();
  audit(req, "delete", { id: doc._id, model: "Stockist" });
  res.json({ success: true, message: "Stockist deleted" });
}

