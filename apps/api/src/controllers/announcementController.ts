import type { Request, Response } from "express";
import { Announcement } from "../models/Announcement.js";
import { sendToRole, snippet } from "../services/pushService.js";
import { audit } from "../utils/audit.js";
import { notFound } from "../utils/errors.js";
import { paged } from "../utils/pagination.js";

const idOf = (req: Request) => (req.params as { id: string }).id;

export async function createAnnouncement(req: Request, res: Response) {
  const doc = await Announcement.create({ ...(req.body as object), createdBy: req.user!._id });
  audit(req, "create", { id: doc._id, model: "Announcement" });
  for (const role of doc.targetRoles) void sendToRole(role, doc.title, snippet(doc.message), { type: "announcement", id: String(doc._id) });
  res.status(201).json({ success: true, data: doc });
}

export async function listAnnouncements(req: Request, res: Response) {
  const { page, limit, unread } = req.query as unknown as { page: number; limit: number; unread?: boolean };
  const u = req.user!;
  const filter: Record<string, unknown> = u.role === "admin" ? {} : { isActive: true, targetRoles: u.role };
  if (unread) filter.readBy = { $ne: u._id };
  const r = await paged(Announcement, filter, { page, limit });
  // Never expose other users' ids; return only whether *I* read it.
  res.json({ ...r, data: r.data.map(({ readBy, ...a }) => ({ ...a, isRead: readBy.some((x) => String(x) === String(u._id)) })) });
}

export async function markRead(req: Request, res: Response) {
  const u = req.user!;
  const r = await Announcement.updateOne(
    { _id: idOf(req), ...(u.role === "admin" ? {} : { isActive: true, targetRoles: u.role }) },
    { $addToSet: { readBy: u._id } },
  );
  if (!r.matchedCount) throw notFound("Announcement not found");
  res.json({ success: true });
}

export async function deleteAnnouncement(req: Request, res: Response) {
  const doc = await Announcement.findByIdAndDelete(idOf(req));
  if (!doc) throw notFound("Announcement not found");
  audit(req, "delete", { id: doc._id, model: "Announcement" });
  res.json({ success: true, message: "Announcement deleted" });
}
