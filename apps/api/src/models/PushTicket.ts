import { Schema, model, type Types } from "mongoose";

/**
 * Expo answers a push in two steps: a ticket right away, and a receipt about 15 minutes later. `DeviceNotRegistered`
 * (the app was uninstalled) is reported mostly in the receipt, so we remember each accepted ticket and look it up later.
 */
export interface IPushTicket {
  _id: Types.ObjectId;
  ticketId: string;
  token: string;
  createdAt: Date;
}

const schema = new Schema<IPushTicket>(
  { ticketId: { type: String, required: true, unique: true }, token: { type: String, required: true } },
  { timestamps: { createdAt: true, updatedAt: false } },
);
// Receipts are only kept by Expo for about a day; anything we could not resolve by then is dropped.
schema.index({ createdAt: 1 }, { expireAfterSeconds: 2 * 86_400 });

export const PushTicket = model<IPushTicket>("PushTicket", schema);
