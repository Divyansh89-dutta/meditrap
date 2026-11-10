import type { Request } from "express";
import type { Types } from "mongoose";
import { AdminAudit, type IAdminAudit } from "../models/AdminAudit.js";

/** Fire-and-forget admin audit entry (who did what to whom, from where). */
export function audit(req: Request, action: IAdminAudit["action"], target?: { id: Types.ObjectId | string; model: string }, note?: string): void {
  if (!req.user) return;
  AdminAudit.create({
    actor: req.user._id, actorEmail: req.user.email, action, note,
    targetId: target?.id, targetModel: target?.model, ip: req.ip, userAgent: req.get("user-agent")?.slice(0, 200),
  }).catch((e: unknown) => console.error("[audit] failed:", e instanceof Error ? e.message : e));
}
