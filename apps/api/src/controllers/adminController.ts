import type { Request, Response } from "express";
import type { Model } from "mongoose";
import { Ad } from "../models/Ad.js";
import { Demand } from "../models/Demand.js";
import { EventLog } from "../models/EventLog.js";
import { Payment } from "../models/Payment.js";
import { Purchaser } from "../models/Purchaser.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { Staff } from "../models/Staff.js";
import { Stockist } from "../models/Stockist.js";
import { UrgentRequest } from "../models/UrgentRequest.js";
import { User } from "../models/User.js";
import { approveAccount, declineAccount } from "../services/adminService.js";
import { audit } from "../utils/audit.js";
import { badRequest, notFound } from "../utils/errors.js";
import { containsRx, paged } from "../utils/pagination.js";
import { cacheGet, cacheSet } from "../services/cache.js";
import { generateSignedUrl } from "../utils/signedUrl.js";

const idOf = (req: Request) => (req.params as { id: string }).id;
const count = <T>(m: { countDocuments(f?: object): Promise<number> } & T, f: object = {}) => m.countDocuments(f);

export async function dashboard(_req: Request, res: Response) {
  const hit = await cacheGet("admin:dashboard"); // a dozen counts + an aggregation; 15 s old numbers are fine
  if (hit) return void res.json(hit);
  const now = new Date();
  const [medicalOwners, pendingUsers, stockistsApproved, stockistsPending, purchasers, staffPending, demands, urgentPending, urgentOpen, activeSubs, revenue, ads] =
    await Promise.all([
      count(User, { role: "medical_owner" }),
      count(User, { accountStatus: "pending_admin_verification" }).then(async (u) => u + (await count(Purchaser, { accountStatus: "pending_admin_verification" }))),
      count(Stockist, { status: "approved" }),
      count(Stockist, { status: "processing" }),
      count(Purchaser),
      count(Staff, { approvalStatus: "pending" }),
      count(Demand),
      count(UrgentRequest, { status: "pending" }),
      count(UrgentRequest, { status: { $in: ["pending", "accepted"] } }),
      count(User, { accountStatus: "active", subscriptionEndDate: { $gt: now } }).then(async (u) => u + (await count(Purchaser, { accountStatus: "active", subscriptionEndDate: { $gt: now } }))),
      Payment.aggregate<{ total: number }>([{ $match: { status: "captured" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
      count(Ad, { isActive: true }),
    ]);
  const body = {
    success: true,
    data: {
      users: { medicalOwners, purchasers, pendingVerification: pendingUsers, activeSubscriptions: activeSubs },
      stockists: { approved: stockistsApproved, pending: stockistsPending },
      staff: { pending: staffPending },
      demands: { total: demands },
      urgentRequests: { pending: urgentPending, open: urgentOpen },
      ads: { active: ads },
      revenue: { totalPaise: revenue[0]?.total ?? 0 },
    },
  };
  await cacheSet("admin:dashboard", body, 15);
  res.json(body);
}

export async function listUsers(req: Request, res: Response) {
  const q = req.query as unknown as { page: number; limit: number; search?: string; role?: string; accountStatus?: string; approved?: boolean };
  const filter: Record<string, unknown> = {};
  if (q.role) filter.role = q.role;
  if (q.accountStatus) filter.accountStatus = q.accountStatus;
  if (q.approved !== undefined) filter.approved = q.approved;
  if (q.search) filter.$or = [{ medicalName: containsRx(q.search) }, { ownerName: containsRx(q.search) }, { email: containsRx(q.search) }];
  res.json(await paged(User, filter, { page: q.page, limit: q.limit }));
}

/** Users and purchasers that paid and are waiting for an admin to activate them. */
export async function pendingVerifications(_req: Request, res: Response) {
  const f = { accountStatus: "pending_admin_verification", paymentStatus: "paid" };
  const [users, purchasers] = await Promise.all([
    User.find(f).select("medicalName ownerName email subscriptionPlan planAmount paidAt").sort({ paidAt: 1 }).lean(),
    Purchaser.find(f).select("fullName email subscriptionPlan planAmount paidAt").sort({ paidAt: 1 }).lean(),
  ]);
  res.json({
    success: true,
    data: [...users.map((u) => ({ ...u, model: "user" as const })), ...purchasers.map((p) => ({ ...p, model: "purchaser" as const }))],
  });
}

export async function approveUser(req: Request, res: Response) {
  const doc = await User.findById(idOf(req));
  if (!doc) throw notFound("User not found");
  await approveAccount(doc, req.user!._id);
  audit(req, "approve", { id: doc._id, model: "User" });
  res.json({ success: true, data: doc });
}

export async function declineUser(req: Request, res: Response) {
  const doc = await User.findById(idOf(req));
  if (!doc) throw notFound("User not found");
  if (doc.role === "admin") throw badRequest("Admins cannot be declined");
  await declineAccount(doc);
  await RefreshToken.updateMany({ userId: doc._id, revokedAt: null }, { revokedAt: new Date() });
  audit(req, "decline", { id: doc._id, model: "User" }, (req.body as { note?: string }).note);
  res.json({ success: true, data: doc });
}

export async function eventLog(req: Request, res: Response) {
  const q = req.query as unknown as { page: number; limit: number; userId?: string; event?: string };
  res.json(await paged(EventLog, { ...(q.userId && { userId: q.userId }), ...(q.event && { event: q.event }) }, { page: q.page, limit: q.limit }));
}

/** Signed, short-lived links to a person's private documents. Admin only; each fetch is audited. */
const DOC_FIELDS = {
  user: [User, ["drugLicenseImage", "aadharImage", "personalPhoto"]],
  purchaser: [Purchaser, ["aadharImage", "photo"]],
  staff: [Staff, ["image", "aadharCard"]],
  stockist: [Stockist, ["licenseImageUrl", "profileImageUrl"]],
} as const;

export async function documents(req: Request, res: Response) {
  const { model, id } = req.params as { model: keyof typeof DOC_FIELDS; id: string };
  const [Model, fields] = DOC_FIELDS[model];
  const doc = (await (Model as typeof User).findById(id).lean()) as Record<string, unknown> | null;
  if (!doc) throw notFound("Record not found");
  const urls = Object.fromEntries(fields.map((f) => [f, generateSignedUrl(doc[f] as string | undefined)]));
  audit(req, "update", { id, model }, "viewed documents");
  res.json({ success: true, data: urls, expiresInSeconds: 300 });
}

/** Month-by-month signups, demands, urgent requests and captured revenue. */
export async function cumulativeReport(req: Request, res: Response) {
  const { months } = req.query as unknown as { months: number };
  const from = new Date();
  from.setUTCDate(1);
  from.setUTCHours(0, 0, 0, 0);
  from.setUTCMonth(from.getUTCMonth() - (months - 1));
  const byMonth = { $dateToString: { format: "%Y-%m", date: "$createdAt" } };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const series = (model: Model<any>, match: object = {}) =>
    model.aggregate<{ _id: string; n: number }>([{ $match: { createdAt: { $gte: from }, ...match } }, { $group: { _id: byMonth, n: { $sum: 1 } } }]);

  const [owners, purchasers, stockists, demands, urgent, revenue] = await Promise.all([
    series(User, { role: "medical_owner" }), series(Purchaser), series(Stockist), series(Demand), series(UrgentRequest),
    Payment.aggregate<{ _id: string; paise: number; n: number }>([
      { $match: { status: "captured", createdAt: { $gte: from } } },
      { $group: { _id: byMonth, paise: { $sum: "$amount" }, n: { $sum: 1 } } },
    ]),
  ]);

  const keys: string[] = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(from);
    d.setUTCMonth(from.getUTCMonth() + i);
    keys.push(d.toISOString().slice(0, 7));
  }
  const pick = (rows: { _id: string; n: number }[], k: string) => rows.find((r) => r._id === k)?.n ?? 0;
  res.json({
    success: true,
    data: keys.map((month) => ({
      month,
      medicalOwners: pick(owners, month), purchasers: pick(purchasers, month), stockists: pick(stockists, month),
      demands: pick(demands, month), urgentRequests: pick(urgent, month),
      payments: revenue.find((r) => r._id === month)?.n ?? 0, revenuePaise: revenue.find((r) => r._id === month)?.paise ?? 0,
    })),
  });
}
