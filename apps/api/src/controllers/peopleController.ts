import type { Request, Response } from "express";
import { RefreshToken } from "../models/RefreshToken.js";
import { Purchaser } from "../models/Purchaser.js";
import { Staff, type IStaff } from "../models/Staff.js";
import { approveAccount, declineAccount } from "../services/adminService.js";
import { sendToUser } from "../services/pushService.js";
import { audit } from "../utils/audit.js";
import { forbidden, notFound } from "../utils/errors.js";
import { containsRx, paged } from "../utils/pagination.js";

const idOf = (req: Request) => (req.params as { id: string }).id;
const revoke = (id: unknown) => RefreshToken.updateMany({ userId: id, revokedAt: null }, { revokedAt: new Date() });

// ---------- staff ----------
/** Which staff the caller may see: admin all, stockist/pharmacy only their own workplace. */
const workplaceScope = (req: Request) => {
  const u = req.user!;
  if (u.role === "admin") return {};
  return { workForType: u.role === "stockist" ? "stockist" : "medical", workForId: u._id };
};

export async function listStaff(req: Request, res: Response) {
  const q = req.query as unknown as { page: number; limit: number; search?: string; status?: IStaff["approvalStatus"]; workForType?: string };
  const filter: Record<string, unknown> = { ...workplaceScope(req) };
  if (q.status) filter.approvalStatus = q.status;
  if (q.workForType && req.user!.role === "admin") filter.workForType = q.workForType;
  if (q.search) filter.$or = [{ fullName: containsRx(q.search) }, { email: containsRx(q.search) }];
  res.json(await paged(Staff, filter, { page: q.page, limit: q.limit }));
}

/** Approve/decline: admin, or the stockist / pharmacy the staff member works for. */
async function decideStaff(req: Request, res: Response, decision: "approved" | "declined") {
  const u = req.user!;
  const staff = await Staff.findById(idOf(req));
  if (!staff) throw notFound("Staff not found");
  const owner = String(staff.workForId) === String(u._id) && staff.workForType === (u.role === "stockist" ? "stockist" : "medical");
  if (u.role !== "admin" && !owner) throw forbidden("Only the admin or the staff member's workplace can do this");

  const now = new Date();
  staff.approvalStatus = decision;
  staff.approved = decision === "approved";
  if (decision === "approved") { staff.approvedAt = now; staff.approvedBy = u._id; }
  else { staff.declinedAt = now; staff.declinedBy = u._id; await revoke(staff._id); }
  await staff.save();
  void sendToUser(staff._id, "staff", decision === "approved" ? "Account approved" : "Account not approved", decision === "approved" ? "You have been approved. Welcome to Meditrap." : "Your request was declined by your workplace.", { type: "account" });
  if (u.role === "admin") audit(req, decision === "approved" ? "approve" : "decline", { id: staff._id, model: "Staff" });
  res.json({ success: true, data: staff });
}
export const approveStaff = (req: Request, res: Response) => decideStaff(req, res, "approved");
export const declineStaff = (req: Request, res: Response) => decideStaff(req, res, "declined");

export async function deleteStaff(req: Request, res: Response) {
  const staff = await Staff.findByIdAndDelete(idOf(req));
  if (!staff) throw notFound("Staff not found");
  await revoke(staff._id);
  audit(req, "delete", { id: staff._id, model: "Staff" });
  res.json({ success: true, message: "Staff deleted" });
}

// ---------- purchasers ----------
export async function listPurchasers(req: Request, res: Response) {
  const q = req.query as unknown as { page: number; limit: number; search?: string; accountStatus?: string };
  const u = req.user!;
  const filter: Record<string, unknown> = u.role === "admin" ? {} : { createdBy: u._id }; // pharmacies see only purchasers they created
  if (q.accountStatus) filter.accountStatus = q.accountStatus;
  if (q.search) filter.$or = [{ fullName: containsRx(q.search) }, { email: containsRx(q.search) }];
  res.json(await paged(Purchaser, filter, { page: q.page, limit: q.limit }));
}

export async function approvePurchaser(req: Request, res: Response) {
  const doc = await Purchaser.findById(idOf(req));
  if (!doc) throw notFound("Purchaser not found");
  await approveAccount(doc, req.user!._id);
  audit(req, "approve", { id: doc._id, model: "Purchaser" });
  res.json({ success: true, data: doc });
}

export async function declinePurchaser(req: Request, res: Response) {
  const doc = await Purchaser.findById(idOf(req));
  if (!doc) throw notFound("Purchaser not found");
  await declineAccount(doc);
  await revoke(doc._id);
  audit(req, "decline", { id: doc._id, model: "Purchaser" });
  res.json({ success: true, data: doc });
}

export async function deletePurchaser(req: Request, res: Response) {
  const doc = await Purchaser.findByIdAndDelete(idOf(req));
  if (!doc) throw notFound("Purchaser not found");
  await revoke(doc._id);
  audit(req, "delete", { id: doc._id, model: "Purchaser" });
  res.json({ success: true, message: "Purchaser deleted" });
}
