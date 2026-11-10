import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import { ROLES, type Role } from "./roles.js";

export interface IAnnouncement {
  _id: Types.ObjectId;
  title: string;
  message: string;
  targetRoles: Role[];
  isActive: boolean;
  createdBy: Types.ObjectId;
  readBy: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}
export type AnnouncementDoc = HydratedDocument<IAnnouncement>;

const announcementSchema = new Schema<IAnnouncement>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    // Uses the real role names (old app used the legacy "user" alias).
    targetRoles: { type: [{ type: String, enum: ROLES }], default: ["medical_owner", "purchaser", "stockist"], index: true },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, required: true },
    readBy: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true },
);

announcementSchema.index({ createdAt: -1 });

export const Announcement = model<IAnnouncement>("Announcement", announcementSchema);
