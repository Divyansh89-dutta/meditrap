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
  /** Lower-cased copies of the names, indexed, so type-ahead search can use a prefix range scan instead of reading every document. */
  nameLower?: string;
  genericLower?: string;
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
    nameLower: { type: String, index: true },
    genericLower: { type: String, index: true },
  },
  { timestamps: true },
);

// Keep the search copies in step with the names on every create/save (updates through the API set them explicitly).
medicineSchema.pre("validate", function () {
  this.nameLower = this.name?.toLowerCase();
  this.genericLower = this.genericName?.toLowerCase();
});

export const Medicine = model<IMedicine>("Medicine", medicineSchema);
