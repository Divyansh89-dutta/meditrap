import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface IUrgentRequestMessage {
  _id: Types.ObjectId;
  requestId: Types.ObjectId;
  senderRole: "medical_owner" | "purchaser";
  senderId: Types.ObjectId;
  senderName?: string;
  text: string;
  deliveredAt?: Date | null;
  readBy: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}
export type UrgentRequestMessageDoc = HydratedDocument<IUrgentRequestMessage>;

const schema = new Schema<IUrgentRequestMessage>(
  {
    requestId: { type: Schema.Types.ObjectId, ref: "UrgentRequest", required: true },
    senderRole: { type: String, enum: ["medical_owner", "purchaser"], required: true },
    senderId: { type: Schema.Types.ObjectId, required: true },
    senderName: { type: String, trim: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    deliveredAt: { type: Date, default: null },
    readBy: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true },
);

schema.index({ requestId: 1, createdAt: 1 });

export const UrgentRequestMessage = model<IUrgentRequestMessage>("UrgentRequestMessage", schema);
