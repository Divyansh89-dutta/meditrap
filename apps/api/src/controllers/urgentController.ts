import type { Request, Response } from "express";
import type { Types } from "mongoose";
import type { PurchaserDoc } from "../models/Purchaser.js";
import type { UserDoc } from "../models/User.js";
import { UrgentRequest, type IUrgentRequest } from "../models/UrgentRequest.js";
import { UrgentRequestMessage } from "../models/UrgentRequestMessage.js";
import { loadUrgentThread } from "../services/chatAccess.js";
import { background, sendToRole, sendToUser, snippet } from "../services/pushService.js";
import { broadcastToRoom, isUserInRoom, urgentRoom } from "../services/wsManager.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/errors.js";
import { paged } from "../utils/pagination.js";

const me = (req: Request) => req.user!;
const same = (a: unknown, b: unknown) => a != null && b != null && String(a) === String(b);

/** Tells the other participant (requester <-> accepting purchaser) about a status change they did not cause. */
function notifyOther(doc: { _id: unknown; createdBy: unknown; acceptedBy?: unknown }, actor: { _id: unknown }, title: string) {
  const byRequester = same(doc.createdBy, actor._id);
  const to = byRequester ? doc.acceptedBy : doc.createdBy;
  if (to) void sendToUser(to, byRequester ? "purchaser" : "medical_owner", title, "Open the request to see the details.", { type: "urgent", id: String(doc._id) });
}

export async function createUrgent(req: Request, res: Response) {
  const { items, urgencyNote } = req.body as { items: IUrgentRequest["items"]; urgencyNote?: string };
  const owner = req.account as UserDoc;
  const doc = await UrgentRequest.create({ createdBy: owner._id, createdByName: owner.medicalName, items, urgencyNote });
  void sendToRole("purchaser", "Urgent request", `${owner.medicalName} needs ${items.length} item${items.length === 1 ? "" : "s"}`, { type: "urgent", id: String(doc._id) }, { accountStatus: "active" });
  res.status(201).json({ success: true, data: doc });
}

export async function listUrgent(req: Request, res: Response) {
  const { page, limit, status, scope } = req.query as unknown as { page: number; limit: number; status?: IUrgentRequest["status"]; scope?: "mine" };
  const u = me(req);
  const filter =
    u.role === "admin" ? { ...(status && { status }) }
    : u.role === "medical_owner" ? { createdBy: u._id, ...(status && { status }) }
    : scope === "mine" ? { acceptedBy: u._id, ...(status && { status }) } // purchaser: my accepted jobs
    : { status: "pending" as const }; // purchaser feed: only open requests
  res.json(await paged(UrgentRequest, filter, { page, limit }));
}

/** Loads a request and checks the caller may see it. Hides existence from outsiders. */
async function loadVisible(req: Request, id: string) {
  const u = me(req);
  const doc = await UrgentRequest.findById(id);
  if (!doc) throw notFound("Request not found");
  const ok =
    u.role === "admin" ||
    same(doc.createdBy, u._id) ||
    same(doc.acceptedBy, u._id) ||
    (u.role === "purchaser" && doc.status === "pending");
  if (!ok) throw notFound("Request not found");
  return doc;
}

export async function getUrgent(req: Request, res: Response) {
  res.json({ success: true, data: await loadVisible(req, (req.params as { id: string }).id) });
}

export async function acceptUrgent(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  const p = req.account as PurchaserDoc;
  // Atomic claim: exactly one purchaser can win a pending request.
  const doc = await UrgentRequest.findOneAndUpdate(
    { _id: id, status: "pending" },
    { status: "accepted", acceptedBy: p._id, acceptedByName: p.fullName, acceptedAt: new Date() },
    { new: true },
  );
  if (!doc) {
    if (!(await UrgentRequest.exists({ _id: id }))) throw notFound("Request not found");
    throw conflict("This request is no longer available");
  }
  void sendToUser(doc.createdBy, "medical_owner", "Request accepted", `${p.fullName} accepted your urgent request`, { type: "urgent", id: String(doc._id) });
  res.json({ success: true, data: doc });
}

export async function completeUrgent(req: Request, res: Response) {
  const doc = await loadVisible(req, (req.params as { id: string }).id);
  const u = me(req);
  if (!(u.role === "admin" || same(doc.createdBy, u._id) || same(doc.acceptedBy, u._id))) throw forbidden();
  if (doc.status !== "accepted") throw badRequest("Only an accepted request can be completed");
  doc.status = "completed";
  doc.completedAt = new Date();
  await doc.save();
  notifyOther(doc, u, "Request completed");
  res.json({ success: true, data: doc });
}

export async function cancelUrgent(req: Request, res: Response) {
  const doc = await loadVisible(req, (req.params as { id: string }).id);
  const u = me(req);
  if (!(u.role === "admin" || same(doc.createdBy, u._id))) throw forbidden("Only the requester can cancel");
  if (doc.status !== "pending" && doc.status !== "accepted") throw badRequest("This request can no longer be cancelled");
  doc.status = "cancelled";
  doc.cancelledAt = new Date();
  await doc.save();
  notifyOther(doc, u, "Request cancelled");
  res.json({ success: true, data: doc });
}

// ---------- chat (requester <-> accepting purchaser) ----------
export async function listUrgentMessages(req: Request, res: Response) {
  const doc = await loadUrgentThread(me(req), (req.params as { id: string }).id, false);
  const { page, limit, after, order } = req.query as unknown as { page: number; limit: number; after?: Date; order: "asc" | "desc" };
  const result = await paged(UrgentRequestMessage, { requestId: doc._id, ...(after && { createdAt: { $gt: after } }) }, { page, limit, sort: { createdAt: order === "desc" ? -1 : 1 } });
  if (me(req).role !== "admin") {
    await UrgentRequestMessage.updateMany({ requestId: doc._id, readBy: { $ne: me(req)._id }, senderId: { $ne: me(req)._id } }, { $addToSet: { readBy: me(req)._id } });
  }
  res.json(result);
}

export async function sendUrgentMessage(req: Request, res: Response) {
  const doc = await loadUrgentThread(me(req), (req.params as { id: string }).id, true);
  const u = me(req);
  const name = u.role === "purchaser" ? (req.account as PurchaserDoc).fullName : (req.account as UserDoc).medicalName;
  const msg = await UrgentRequestMessage.create({
    requestId: doc._id, text: (req.body as { text: string }).text,
    senderRole: u.role === "purchaser" ? "purchaser" : "medical_owner",
    senderId: u._id as Types.ObjectId, senderName: name, readBy: [u._id], deliveredAt: new Date(),
  });
  void background(async () => {
    const toPurchaser = same(doc.createdBy, u._id);
    const to = toPurchaser ? doc.acceptedBy : doc.createdBy;
    if (to && !(await isUserInRoom(to, urgentRoom(doc._id)))) await sendToUser(to, toPurchaser ? "purchaser" : "medical_owner", name ?? "New message", snippet((req.body as { text: string }).text), { type: "urgent", id: String(doc._id) });
  });
  broadcastToRoom(urgentRoom(doc._id), { type: "chat:message", room: urgentRoom(doc._id), message: msg });
  res.status(201).json({ success: true, data: msg });
}
