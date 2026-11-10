import { Schema, model, type Types } from "mongoose";

/** One row per RevenueCat webhook event id: the unique index is the idempotency lock (RevenueCat retries deliveries). */
export interface IBillingEvent {
  _id: Types.ObjectId;
  eventId: string;
  type: string;
  appUserId?: string;
  eventAt?: Date;
  createdAt: Date;
}

const schema = new Schema<IBillingEvent>(
  { eventId: { type: String, required: true, unique: true }, type: { type: String, required: true }, appUserId: String, eventAt: Date },
  { timestamps: { createdAt: true, updatedAt: false } },
);
// Event ids are only needed while retries are possible; keep 90 days.
schema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 86_400 });

export const BillingEvent = model<IBillingEvent>("BillingEvent", schema);
