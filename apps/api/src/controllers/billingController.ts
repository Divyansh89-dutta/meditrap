import type { Request, Response } from "express";
import { handleRevenueCatEvent, syncFromRevenueCat, verifyWebhookAuth, type RcEvent } from "../services/billingService.js";
import { HttpError } from "../utils/errors.js";

/** RevenueCat -> us. Authenticated by the shared Authorization header (no user token). */
export async function revenueCatWebhook(req: Request, res: Response) {
  if (!verifyWebhookAuth(req.get("authorization"))) throw new HttpError(401, "Invalid webhook authorization", "unauthorized");
  const event = (req.body as { event?: RcEvent } | undefined)?.event;
  if (!event) throw new HttpError(400, "Missing event", "bad_request");
  const { result } = await handleRevenueCatEvent(event);
  res.json({ success: true, result });
}

/** The app calls this after a store purchase/restore; the server verifies with RevenueCat itself. */
export async function sync(req: Request, res: Response) {
  const model = req.user!.role === "purchaser" ? "Purchaser" : "User";
  const r = await syncFromRevenueCat(model, String(req.user!._id));
  res.json({ success: true, active: r.active, planKey: r.planKey, expiresAt: r.expiresAt });
}
