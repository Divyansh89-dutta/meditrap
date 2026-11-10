import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export const SUPPLIER_DEMAND_STATUS = ["pending", "sent", "accepted", "dispatched", "completed", "rejected"] as const;

export interface ISupplierDemand {
  _id: Types.ObjectId;
  stockistId: Types.ObjectId;
  originalDemandId: Types.ObjectId;
  items: { name: string; qty: number }[];
  status: (typeof SUPPLIER_DEMAND_STATUS)[number];
  sentAt?: Date | null;
  acceptedAt?: Date | null;
  dispatchedAt?: Date | null;
  completedAt?: Date | null;
  rejectedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
export type SupplierDemandDoc = HydratedDocument<ISupplierDemand>;

const supplierDemandSchema = new Schema<ISupplierDemand>(
  {
    stockistId: { type: Schema.Types.ObjectId, ref: "Stockist", required: true },
    originalDemandId: { type: Schema.Types.ObjectId, ref: "Demand", required: true },
    items: {
      type: [new Schema({ name: { type: String, required: true, trim: true }, qty: { type: Number, default: 1, min: 1 } }, { _id: false })],
      validate: [(v: unknown[]) => v.length > 0, "At least one item is required"],
    },
    status: { type: String, enum: SUPPLIER_DEMAND_STATUS, default: "pending" },
    sentAt: { type: Date, default: null },
    acceptedAt: { type: Date, default: null },
    dispatchedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    rejectedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

supplierDemandSchema.index({ stockistId: 1, status: 1, createdAt: -1 });
supplierDemandSchema.index({ originalDemandId: 1, stockistId: 1 }, { unique: true });

export const SupplierDemand = model<ISupplierDemand>("SupplierDemand", supplierDemandSchema);
