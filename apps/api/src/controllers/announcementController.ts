import type { Request, Response } from "express";
import { Announcement } from "../models/Announcement.js";
import { AnnouncementRead } from "../models/AnnouncementRead.js";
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
  if (unread) {
    const read = await AnnouncementRead.find({ userId: u._id }).select("announcementId").lean();
    filter._id = { $nin: read.map((r) => r.announcementId) };
  }
  const r = await paged(Announcement, filter, { page, limit });
  // Only whether *I* read each one (and only for this page); other readers are never exposed.
  const mine = await AnnouncementRead.find({ userId: u._id, announcementId: { $in: r.data.map((a) => a._id) } }).select("announcementId").lean();
  const readIds = new Set(mine.map((m) => String(m.announcementId)));
  res.json({ ...r, data: r.data.map((a) => ({ ...a, isRead: readIds.has(String(a._id)) })) });
}

export async function markRead(req: Request, res: Response) {
  const u = req.user!;
  const visible = await Announcement.exists({ _id: idOf(req), ...(u.role === "admin" ? {} : { isActive: true, targetRoles: u.role }) });
  if (!visible) throw notFound("Announcement not found");
  await AnnouncementRead.updateOne({ announcementId: idOf(req), userId: u._id }, { $setOnInsert: {} }, { upsert: true });
  res.json({ success: true });
}

export async function deleteAnnouncement(req: Request, res: Response) {
  const doc = await Announcement.findByIdAndDelete(idOf(req));
  if (!doc) throw notFound("Announcement not found");
  await AnnouncementRead.deleteMany({ announcementId: doc._id });
  audit(req, "delete", { id: doc._id, model: "Announcement" });
  res.json({ success: true, message: "Announcement deleted" });
}
