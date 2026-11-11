import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface IEventLog {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  userModel: "User" | "Purchaser" | "Stockist" | "Staff";
  event: string;
  data: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}
export type EventLogDoc = HydratedDocument<IEventLog>;

const eventLogSchema = new Schema<IEventLog>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    userModel: { type: String, enum: ["User", "Purchaser", "Stockist", "Staff"], required: true },
    event: { type: String, required: true, index: true },
    data: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

eventLogSchema.index({ userId: 1, createdAt: -1 });
// The privacy policy promises security logs are kept 12 months: MongoDB deletes older rows itself.
eventLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 86_400, name: "createdAt_ttl" });

export const EventLog = model<IEventLog>("EventLog", eventLogSchema);
