import type { Request, Response } from "express";
import { deleteFromCloudinary, uploadToCloudinary } from "../config/cloudinary.js";
import { Ad, type IAd } from "../models/Ad.js";
import { Stockist } from "../models/Stockist.js";
import { getUploadedFile } from "../middlewares/upload.js";
import { audit } from "../utils/audit.js";
import { badRequest, forbidden, notFound } from "../utils/errors.js";
import { paged, type Lean } from "../utils/pagination.js";
import { generateSignedUrl } from "../utils/signedUrl.js";

const idOf = (req: Request) => (req.params as { id: string }).id;
const publicId = (ref: string) => ref.slice(0, ref.lastIndexOf("."));

/** Ad media is stored private; every response carries a short-lived signed URL instead. */
const present = (ad: Lean<IAd>) => ({ ...ad, mediaUrl: generateSignedUrl(ad.mediaUrl, { resourceType: ad.mediaType }) });

async function ownedAd(req: Request) {
  const ad = await Ad.findById(idOf(req));
  if (!ad) throw notFound("Ad not found");
  const u = req.user!;
  if (u.role !== "admin" && String(ad.stockistId) !== String(u._id)) throw forbidden("You can only manage your own ads");
  return ad;
}

export async function createAd(req: Request, res: Response) {
  const u = req.user!;
  const { title, stockistId, expiresAt } = req.body as { title: string; stockistId?: string; expiresAt?: Date };
  const file = getUploadedFile(req, "media");
  if (!file) throw badRequest('"media" file is required');

  const ownerId = u.role === "stockist" ? String(u._id) : stockistId;
  if (!ownerId) throw badRequest("stockistId is required");
  const stockist = await Stockist.findOne({ _id: ownerId, status: "approved" }).select("name");
  if (!stockist) throw notFound("Stockist not found");

  const mediaType = file.mimetype.startsWith("video/") ? "video" : "image";
  const up = await uploadToCloudinary(file.buffer, "ads", mediaType);
  try {
    const ad = await Ad.create({ title, stockistId: stockist._id, stockistName: stockist.name, mediaType, mediaUrl: up.ref, expiresAt, createdBy: u._id,
      // Stockist ads are user-generated content shown to every user: they wait for an admin to switch them on.
      isActive: u.role === "admin" });
    if (u.role === "admin") audit(req, "create", { id: ad._id, model: "Ad" });
    res.status(201).json({ success: true, data: present(ad.toObject() as Lean<IAd>) });
  } catch (e) {
    await deleteFromCloudinary(up.publicId, mediaType).catch(() => undefined);
    throw e;
  }
}

export async function listAds(req: Request, res: Response) {
  const { page, limit, stockistId } = req.query as unknown as { page: number; limit: number; stockistId?: string };
  const admin = req.user!.role === "admin";
  const now = new Date();
  const filter: Record<string, unknown> = admin ? {} : { isActive: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] };
  if (stockistId) filter.stockistId = stockistId;
  const r = await paged(Ad, filter, { page, limit });
  res.json({ ...r, data: r.data.map(present) });
}

export async function updateAd(req: Request, res: Response) {
  const ad = await ownedAd(req);
  const body = req.body as Record<string, unknown>;
  // Only admins moderate: a stockist must not be able to switch back on an ad an admin paused or has not approved.
  if ("isActive" in body && req.user!.role !== "admin") throw forbidden("Only an administrator can activate or pause ads");
  ad.set(body);
  await ad.save();
  res.json({ success: true, data: present(ad.toObject() as Lean<IAd>) });
}

export async function deleteAd(req: Request, res: Response) {
  const ad = await ownedAd(req);
  await ad.deleteOne();
  await deleteFromCloudinary(publicId(ad.mediaUrl), ad.mediaType).catch(() => undefined);
  if (req.user!.role === "admin") audit(req, "delete", { id: ad._id, model: "Ad" });
  res.json({ success: true, message: "Ad deleted" });
}

// ponytail: raw counters, trivially inflatable by one user; dedupe per user/day if ad billing ever depends on them.
const bump = (field: "clickCount" | "impressionCount") => async (req: Request, res: Response) => {
  const r = await Ad.updateOne({ _id: idOf(req), isActive: true }, { $inc: { [field]: 1 } });
  if (!r.matchedCount) throw notFound("Ad not found");
  res.json({ success: true });
};
export const clickAd = bump("clickCount");
export const impressionAd = bump("impressionCount");
