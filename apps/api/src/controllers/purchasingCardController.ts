import type { Request, Response } from "express";
import { PurchaseCardRequest } from "../models/PurchaseCardRequest.js";
import { User } from "../models/User.js";
import { audit } from "../utils/audit.js";
import { badRequest, conflict, notFound } from "../utils/errors.js";
import { paged } from "../utils/pagination.js";

const userIdOf = (req: Request) => (req.params as { userId: string }).userId;

export async function requestCard(req: Request, res: Response) {
  const owner = await User.findById(req.user!._id);
  if (!owner) throw notFound("Account not found");
  if (owner.hasPurchasingCard) throw conflict("You already have a purchasing card");
  if (await PurchaseCardRequest.exists({ requester: owner._id, status: "pending" })) throw conflict("A request is already pending");

  const { stockistIds } = req.body as { stockistIds?: string[] };
  const doc = await PurchaseCardRequest.create({ requester: owner._id, stockists: stockistIds ?? [] });
  owner.purchasingCardRequested = true;
  await owner.save();
  res.status(201).json({ success: true, data: doc });
}

export async function listCardRequests(req: Request, res: Response) {
  const { page, limit, status } = req.query as unknown as { page: number; limit: number; status?: string };
  res.json(await paged(PurchaseCardRequest, status ? { status } : {}, {
    page, limit, populate: { path: "requester", select: "medicalName ownerName email" },
  }));
}

export async function approveCard(req: Request, res: Response) {
  const user = await User.findById(userIdOf(req));
  if (!user) throw notFound("User not found");
  const reqDoc = await PurchaseCardRequest.findOne({ requester: user._id, status: "pending" }).sort({ createdAt: -1 });
  if (!reqDoc) throw badRequest("No pending purchasing-card request for this user");

  reqDoc.status = "approved";
  reqDoc.decidedBy = req.user!._id;
  reqDoc.decidedAt = new Date();
  user.hasPurchasingCard = true;
  user.purchasingCardRequested = false;
  await Promise.all([reqDoc.save(), user.save()]);
  audit(req, "approve", { id: user._id, model: "PurchasingCard" });
  res.json({ success: true, data: reqDoc });
}

export async function revokeCard(req: Request, res: Response) {
  const user = await User.findById(userIdOf(req));
  if (!user) throw notFound("User not found");
  if (!user.hasPurchasingCard) throw badRequest("This user has no purchasing card");

  user.hasPurchasingCard = false;
  user.purchasingCardRequested = false;
  await Promise.all([
    user.save(),
    PurchaseCardRequest.updateMany({ requester: user._id, status: "approved" }, { status: "revoked", decidedBy: req.user!._id, decidedAt: new Date() }),
  ]);
  audit(req, "update", { id: user._id, model: "PurchasingCard" }, "revoked");
  res.json({ success: true, message: "Purchasing card revoked" });
}
