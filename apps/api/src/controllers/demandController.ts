import type { Request, Response } from "express";
import type { Types } from "mongoose";
import { Demand } from "../models/Demand.js";
import { DemandMessage } from "../models/DemandMessage.js";
import { Stockist } from "../models/Stockist.js";
import { SupplierDemand, type ISupplierDemand } from "../models/SupplierDemand.js";
import type { UserDoc } from "../models/User.js";
import { getCatalog } from "../services/catalogCache.js";
import { resolveDemandThread } from "../services/chatAccess.js";
import { background, sendToUser, sendToUsers, snippet } from "../services/pushService.js";
import { broadcastToRoom, demandRoom, isUserInRoom } from "../services/wsManager.js";
import { distribute, type LineInput } from "../services/demandDistribution.js";
import { badRequest, forbidden, notFound } from "../utils/errors.js";
import { paged } from "../utils/pagination.js";

const me = (req: Request) => req.user!;

// ---------- create ----------
export async function createDemand(req: Request, res: Response) {
  const { lines, note } = req.body as { lines: LineInput[]; note?: string };
  const owner = req.account as UserDoc;

  const [catalog, suppliers] = await getCatalog();
  const d = distribute(
    lines,
    catalog.map((m) => ({ _id: m._id, name: m.name, genericName: m.genericName, stockists: m.stockists })),
    suppliers.map((s) => ({ _id: s._id, name: s.name, phone: s.phone, medicines: s.medicines })),
  );

  const demand = await Demand.create({
    purchaserId: owner._id, purchaserName: owner.medicalName, lines: d.lines, inventorySnapshot: d.inventory, note,
  });
  const now = new Date();
  const supplierDemands = d.bySupplier.size
    ? await SupplierDemand.insertMany(
        [...d.bySupplier].map(([stockistId, items]) => ({ stockistId, originalDemandId: demand._id, items, status: "sent", sentAt: now })),
      )
    : [];

  void sendToUsers(supplierDemands.map((s) => s.stockistId), "stockist", "New demand", `${owner.medicalName}: ${d.lines.length} item${d.lines.length === 1 ? "" : "s"}`, { type: "demand", id: String(demand._id) });
  res.status(201).json({
    success: true,
    message: supplierDemands.length ? "Demand sent to matching stockists" : "Demand saved, but no stockist currently carries these items",
    data: { demand, supplierDemands, suppliersInvolved: supplierDemands.length, unfulfilledItems: d.unfulfilled },
  });
}

// ---------- read ----------
export async function listDemands(req: Request, res: Response) {
  const { page, limit, status } = req.query as unknown as { page: number; limit: number; status?: ISupplierDemand["status"] };
  const u = me(req);
  if (u.role === "stockist") {
    // A stockist's "demand" is their slice (SupplierDemand), never the whole list.
    return void res.json(
      await paged(SupplierDemand, { stockistId: u._id, ...(status && { status }) }, {
        page, limit,
        populate: { path: "originalDemandId", select: "purchaserName note createdAt" },
      }),
    );
  }
  const filter = u.role === "admin" ? {} : { purchaserId: u._id };
  res.json(await paged(Demand, filter, { page, limit }));
}

export async function getDemand(req: Request, res: Response) {
  const u = me(req);
  const { id } = req.params as { id: string };
  const demand = await Demand.findById(id).lean();
  if (!demand) throw notFound("Demand not found");

  if (u.role === "stockist") {
    const slice = await SupplierDemand.findOne({ originalDemandId: id, stockistId: u._id }).lean();
    if (!slice) throw notFound("Demand not found"); // don't reveal other pharmacies' demands exist
    // Stockists see only their own items, not the other stockists or lines assigned elsewhere.
    return void res.json({
      success: true,
      data: { _id: demand._id, purchaserName: demand.purchaserName, note: demand.note, createdAt: demand.createdAt, supplierDemand: slice },
    });
  }
  if (u.role !== "admin" && String(demand.purchaserId) !== String(u._id)) throw notFound("Demand not found");

  const slices = await SupplierDemand.find({ originalDemandId: id }).lean();
  // Resolved by hand, not populate(): a deleted stockist would populate to null and break every client that reads `.name`.
  const stockists = await Stockist.find({ _id: { $in: slices.map((s) => s.stockistId) } }).select("name contactPerson phone address.city address.state").lean();
  const byId = new Map(stockists.map((s) => [String(s._id), s]));
  const supplierDemands = slices.map((s) => ({ ...s, stockistId: byId.get(String(s.stockistId)) ?? { _id: s.stockistId, name: "Deleted stockist" } }));
  res.json({ success: true, data: { ...demand, supplierDemands } });
}

// ---------- stockist workflow ----------
const TRANSITIONS: Record<string, { from: ISupplierDemand["status"][]; stamp: keyof ISupplierDemand; text: string }> = {
  accepted: { from: ["pending", "sent"], stamp: "acceptedAt", text: "The stockist accepted your demand." },
  rejected: { from: ["pending", "sent"], stamp: "rejectedAt", text: "The stockist declined your demand." },
  dispatched: { from: ["accepted"], stamp: "dispatchedAt", text: "The stockist dispatched your order." },
  completed: { from: ["dispatched"], stamp: "completedAt", text: "The order was marked completed." },
};

export async function updateSupplierStatus(req: Request, res: Response) {
  const { supplierDemandId } = req.params as { supplierDemandId: string };
  const { status } = req.body as { status: keyof typeof TRANSITIONS };
  const t = TRANSITIONS[status]!;
  // Atomic: only moves forward from an allowed state, and only for the owning stockist.
  const sd = await SupplierDemand.findOneAndUpdate(
    { _id: supplierDemandId, stockistId: me(req)._id, status: { $in: t.from } },
    { status, [t.stamp]: new Date() },
    { new: true },
  );
  if (!sd) {
    const exists = await SupplierDemand.exists({ _id: supplierDemandId, stockistId: me(req)._id });
    if (!exists) throw notFound("Demand not found");
    throw badRequest(`Cannot mark this demand "${status}" from its current status`);
  }
  const note = await DemandMessage.create({
    demandId: sd.originalDemandId, supplierDemandId: sd._id, senderRole: "system", text: t.text, deliveredAt: new Date(),
  });
  broadcastToRoom(demandRoom(sd._id), { type: "chat:message", room: demandRoom(sd._id), message: note });
  void background(async () => {
    const demand = await Demand.findById(sd.originalDemandId).select("purchaserId").lean();
    if (demand) await sendToUser(demand.purchaserId, "medical_owner", "Demand update", `${(req.account as { name: string }).name}: ${t.text}`, { type: "demand", id: String(sd.originalDemandId) });
  });
  res.json({ success: true, data: sd });
}

// ---------- chat ----------
export async function listDemandMessages(req: Request, res: Response) {
  const { demandId } = req.params as { demandId: string };
  const { page, limit, after, stockistId, order } = req.query as unknown as { page: number; limit: number; after?: Date; stockistId?: string; order: "asc" | "desc" };
  const sd = await resolveDemandThread(me(req), demandId, stockistId, false);
  const result = await paged(DemandMessage, { supplierDemandId: sd._id, ...(after && { createdAt: { $gt: after } }) }, { page, limit, sort: { createdAt: order === "desc" ? -1 : 1 } });
  if (me(req).role !== "admin") {
    // mark the other side's messages as read by me
    await DemandMessage.updateMany({ supplierDemandId: sd._id, readBy: { $ne: me(req)._id }, senderId: { $ne: me(req)._id } }, { $addToSet: { readBy: me(req)._id } });
  }
  res.json(result);
}

export async function sendDemandMessage(req: Request, res: Response) {
  const { demandId } = req.params as { demandId: string };
  const { text, stockistId } = req.body as { text: string; stockistId?: string };
  const sd = await resolveDemandThread(me(req), demandId, stockistId, true);
  const u = me(req);
  const name = u.role === "stockist" ? (req.account as { name: string }).name : (req.account as UserDoc).medicalName;
  const msg = await DemandMessage.create({
    demandId: sd.originalDemandId, supplierDemandId: sd._id, text,
    senderRole: u.role === "stockist" ? "stockist" : "medical_owner",
    senderId: u._id as Types.ObjectId, senderName: name, readBy: [u._id], deliveredAt: new Date(),
  });
  void background(async () => {
    // tell the other side, unless they already have this chat open (the socket delivered it)
    const toStockist = u.role !== "stockist";
    const demand = toStockist ? null : await Demand.findById(sd.originalDemandId).select("purchaserId").lean();
    const to = toStockist ? sd.stockistId : demand?.purchaserId;
    if (to && !(await isUserInRoom(to, demandRoom(sd._id)))) await sendToUser(to, toStockist ? "stockist" : "medical_owner", name ?? "New message", snippet(text), { type: "demand", id: String(sd.originalDemandId) });
  });
  broadcastToRoom(demandRoom(sd._id), { type: "chat:message", room: demandRoom(sd._id), message: msg }); // everyone in this thread, including the sender's other devices
  res.status(201).json({ success: true, data: msg });
}
