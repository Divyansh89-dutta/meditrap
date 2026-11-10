import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export const LINE_STATUS = ["unmatched", "matched", "assigned"] as const;

export interface IDemandLine {
  name: string;
  qty: number;
  matchedMedicineId?: Types.ObjectId | null;
  matchedMedicineName?: string | null;
  assignedStockistIds: Types.ObjectId[];
  assignedStockistNames: string[];
  status: (typeof LINE_STATUS)[number];
}

export interface IInventorySnapshot {
  medicineId?: Types.ObjectId | null;
  medicineName?: string;
  requestedAs?: string;
  stockists: { id: Types.ObjectId; name: string; phone?: string }[];
}

export interface IDemand {
  _id: Types.ObjectId;
  /** Owner. Real ObjectId ref now (old app stored a client-supplied string). */
  purchaserId: Types.ObjectId;
  purchaserName?: string;
  lines: IDemandLine[];
  inventorySnapshot: IInventorySnapshot[];
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}
export type DemandDoc = HydratedDocument<IDemand>;

const lineSchema = new Schema<IDemandLine>(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    qty: { type: Number, default: 1, min: 1 },
    matchedMedicineId: { type: Schema.Types.ObjectId, ref: "Medicine", default: null },
    matchedMedicineName: { type: String, default: null },
    assignedStockistIds: { type: [{ type: Schema.Types.ObjectId, ref: "Stockist" }], default: [] },
    assignedStockistNames: { type: [{ type: String, trim: true }], default: [] },
    status: { type: String, enum: LINE_STATUS, default: "unmatched" },
  },
  { _id: false },
);

const demandSchema = new Schema<IDemand>(
  {
    purchaserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    purchaserName: { type: String, trim: true },
    lines: { type: [lineSchema], validate: [(v: unknown[]) => v.length > 0, "At least one line is required"] },
    inventorySnapshot: {
      type: [
        new Schema(
          {
            medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", default: null },
            medicineName: String,
            requestedAs: String,
            stockists: [{ _id: false, id: { type: Schema.Types.ObjectId, ref: "Stockist" }, name: String, phone: String }],
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    note: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

demandSchema.index({ purchaserId: 1, createdAt: -1 });

export const Demand = model<IDemand>("Demand", demandSchema);
