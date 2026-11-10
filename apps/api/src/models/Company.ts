import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export interface ICompany {
  _id: Types.ObjectId;
  name: string;
  description?: string;
  active: boolean;
  stockists: Types.ObjectId[];
  stockistNames: string[];
  createdAt: Date;
  updatedAt: Date;
}
export type CompanyDoc = HydratedDocument<ICompany>;

const companySchema = new Schema<ICompany>(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500 },
    active: { type: Boolean, default: true, index: true },
    stockists: { type: [{ type: Schema.Types.ObjectId, ref: "Stockist" }], default: [], index: true },
    stockistNames: { type: [String], default: [] },
  },
  { timestamps: true },
);

export const Company = model<ICompany>("Company", companySchema);
