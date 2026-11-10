import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface IMedicine {
  _id: Types.ObjectId;
  name: string;
  genericName?: string;
  manufacturer?: string;
  price?: number;
  category?: string;
  company?: Types.ObjectId;
  companyName?: string;
  stockists: Types.ObjectId[];
  stockistNames: string[];
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}
export type MedicineDoc = HydratedDocument<IMedicine>;

const medicineSchema = new Schema<IMedicine>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120, index: true },
    genericName: { type: String, trim: true, maxlength: 120, index: true },
    manufacturer: { type: String, trim: true, maxlength: 120 },
    price: { type: Number, min: 0 },
    category: { type: String, trim: true, maxlength: 120, index: true },
    company: { type: Schema.Types.ObjectId, ref: "Company", index: true },
    companyName: { type: String, trim: true, maxlength: 120 },
    stockists: { type: [{ type: Schema.Types.ObjectId, ref: "Stockist" }], default: [], index: true },
    stockistNames: { type: [{ type: String, trim: true, maxlength: 120 }], default: [] },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

medicineSchema.index({ name: "text", genericName: "text" });

export const Medicine = model<IMedicine>("Medicine", medicineSchema);
