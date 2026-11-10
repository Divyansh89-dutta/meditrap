import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import { hideOnJson, passwordResetFields, type IPasswordReset } from "./_shared.js";

export const STOCKIST_STATUS = ["processing", "approved", "declined"] as const;

export interface IStockist extends IPasswordReset {
  _id: Types.ObjectId;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  password?: string;
  address?: { street?: string; city?: string; state?: string; pincode?: string };
  licenseNumber?: string;
  licenseExpiry?: Date;
  /** Cloudinary authenticated-asset ref. */
  licenseImageUrl?: string;
  dob?: Date;
  bloodGroup?: string;
  medicines: string[];
  availableItems: { name: string }[];
  profileImageUrl?: string;
  roleType?: string;
  cntxNumber?: string;
  /** Self-signups start as `processing` / not approved (old app auto-approved). */
  approved: boolean;
  declined: boolean;
  declinedAt?: Date;
  status: (typeof STOCKIST_STATUS)[number];
  approvedAt?: Date;
  approvedBy?: Types.ObjectId;
  companies: Types.ObjectId[];
  companyNames: string[];
  pushTokens: string[];
  createdAt: Date;
  updatedAt: Date;
}
export type StockistDoc = HydratedDocument<IStockist>;

const stockistSchema = new Schema<IStockist>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120, index: true },
    contactPerson: { type: String, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true, unique: true, sparse: true, maxlength: 120 },
    password: { type: String, select: false },
    address: {
      street: { type: String, trim: true, maxlength: 200 },
      city: { type: String, trim: true, maxlength: 120 },
      state: { type: String, trim: true, maxlength: 120 },
      pincode: { type: String, trim: true, maxlength: 12 },
    },
    licenseNumber: { type: String, trim: true, maxlength: 60 },
    licenseExpiry: Date,
    licenseImageUrl: { type: String, trim: true },
    dob: Date,
    bloodGroup: { type: String, trim: true, maxlength: 5 },
    medicines: { type: [{ type: String, trim: true }], default: [], index: true },
    availableItems: { type: [{ _id: false, name: { type: String, trim: true } }], default: [] },
    profileImageUrl: { type: String, trim: true },
    roleType: { type: String, trim: true, maxlength: 40 },
    cntxNumber: { type: String, trim: true, maxlength: 40 },
    approved: { type: Boolean, default: false },
    declined: { type: Boolean, default: false },
    declinedAt: Date,
    status: { type: String, enum: STOCKIST_STATUS, default: "processing" },
    approvedAt: Date,
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    companies: { type: [{ type: Schema.Types.ObjectId, ref: "Company" }], default: [] },
    companyNames: { type: [{ type: String, trim: true }], default: [] },
    pushTokens: { type: [String], default: [] },
    ...passwordResetFields,
  },
  { timestamps: true },
);

stockistSchema.index({ status: 1, approved: 1 });
stockistSchema.index({ "address.city": 1 });
stockistSchema.set("toJSON", {
  transform: hideOnJson("password", "resetPasswordToken", "resetPasswordExpires", "licenseImageUrl", "pushTokens"),
});

export const Stockist = model<IStockist>("Stockist", stockistSchema);
