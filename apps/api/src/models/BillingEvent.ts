import { Schema, model, type Types } from "mongoose";

/**
 * One row per RevenueCat webhook event id: the unique index is the idempotency lock (RevenueCat retries deliveries).
 * The row only means "done" once `doneAt` is set; a failed attempt removes it, a crashed one is taken over after a while.
 */
export interface IBillingEvent {
  _id: Types.ObjectId;
  eventId: string;
  type: string;
  appUserId?: string;
  eventAt?: Date;
  /** When a worker last took this event. */
  lockedAt: Date;
  /** Set once the event has been fully applied. Absent = in progress, or a worker died half way. */
  doneAt?: Date;
  createdAt: Date;
}

const schema = new Schema<IBillingEvent>(
  { eventId: { type: String, required: true, unique: true }, type: { type: String, required: true }, appUserId: String, eventAt: Date, lockedAt: { type: Date, default: Date.now }, doneAt: Date },
  { timestamps: { createdAt: true, updatedAt: false } },
);
// Event ids are only needed while retries are possible; keep 90 days.
schema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 86_400 });

export const BillingEvent = model<IBillingEvent>("BillingEvent", schema);
