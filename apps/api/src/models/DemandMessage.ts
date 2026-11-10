import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface IDemandMessage {
  _id: Types.ObjectId;
  demandId: Types.ObjectId;
  /** One chat thread per pharmacy↔stockist slice. */
  supplierDemandId: Types.ObjectId;
  senderRole: "medical_owner" | "stockist" | "system";
  senderId?: Types.ObjectId | null;
  senderName?: string;
  text: string;
  deliveredAt?: Date | null;
  readBy: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}
export type DemandMessageDoc = HydratedDocument<IDemandMessage>;

const demandMessageSchema = new Schema<IDemandMessage>(
  {
    demandId: { type: Schema.Types.ObjectId, ref: "Demand", required: true },
    supplierDemandId: { type: Schema.Types.ObjectId, ref: "SupplierDemand", required: true },
    senderRole: { type: String, enum: ["medical_owner", "stockist", "system"], required: true },
    senderId: { type: Schema.Types.ObjectId, default: null },
    senderName: { type: String, trim: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    deliveredAt: { type: Date, default: null },
    readBy: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true },
);

demandMessageSchema.index({ supplierDemandId: 1, createdAt: 1 });
demandMessageSchema.index({ demandId: 1, createdAt: 1 });

export const DemandMessage = model<IDemandMessage>("DemandMessage", demandMessageSchema);
