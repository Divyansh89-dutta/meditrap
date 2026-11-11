import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export const AUDIT_ACTIONS = [
  "approve", "decline", "suspend", "reactivate", "verify_payment", "reject", "delete", "create", "update",
] as const;

export interface IAdminAudit {
  _id: Types.ObjectId;
  actor: Types.ObjectId;
  actorEmail?: string;
  targetId?: Types.ObjectId;
  targetModel?: string;
  action: (typeof AUDIT_ACTIONS)[number];
  note?: string;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
  updatedAt: Date;
}
export type AdminAuditDoc = HydratedDocument<IAdminAudit>;

const adminAuditSchema = new Schema<IAdminAudit>(
  {
    actor: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    actorEmail: String,
    targetId: { type: Schema.Types.ObjectId, index: true },
    targetModel: String,
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    note: { type: String, trim: true, maxlength: 500 },
    ip: { type: String, trim: true },
    userAgent: { type: String, trim: true },
  },
  { timestamps: true },
);

adminAuditSchema.index({ createdAt: -1 });
// Same 12-month retention as the event log (privacy policy).
adminAuditSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 86_400, name: "createdAt_ttl" });

export const AdminAudit = model<IAdminAudit>("AdminAudit", adminAuditSchema);
