import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export const CARD_REQUEST_STATUS = ["pending", "approved", "rejected", "revoked"] as const;

export interface IPurchaseCardRequest {
  _id: Types.ObjectId;
  requester: Types.ObjectId;
  /** Stockists the requester wants to be vouched for by. */
  stockists: Types.ObjectId[];
  approvals: { stockist: Types.ObjectId; approvedAt: Date }[];
  status: (typeof CARD_REQUEST_STATUS)[number];
  decidedBy?: Types.ObjectId;
  decidedAt?: Date;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}
export type PurchaseCardRequestDoc = HydratedDocument<IPurchaseCardRequest>;

const schema = new Schema<IPurchaseCardRequest>(
  {
    requester: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    stockists: { type: [{ type: Schema.Types.ObjectId, ref: "Stockist" }], default: [] },
    approvals: { type: [new Schema({ stockist: { type: Schema.Types.ObjectId, ref: "Stockist" }, approvedAt: Date }, { _id: false })], default: [] },
    status: { type: String, enum: CARD_REQUEST_STATUS, default: "pending", index: true },
    decidedBy: { type: Schema.Types.ObjectId, ref: "User" },
    decidedAt: Date,
    note: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

export const PurchaseCardRequest = model<IPurchaseCardRequest>("PurchaseCardRequest", schema);
