import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import { hideOnJson, passwordResetFields, subscriptionFields, type IPasswordReset, type ISubscription } from "./_shared.js";

export interface IUser extends ISubscription, IPasswordReset {
  _id: Types.ObjectId;
  medicalName: string;
  ownerName: string;
  address: string;
  email: string;
  contactNo: string;
  drugLicenseNo: string;
  /** Cloudinary authenticated-asset ref (`public_id.format`). Serve only via signed URL. */
  drugLicenseImage: string;
  aadharNo?: string;
  aadharImage?: string;
  personalPhoto?: string;
  password: string;
  role: "medical_owner" | "admin";
  isVerified: boolean;
  approved: boolean;
  declined: boolean;
  approvedAt?: Date;
  hasPurchasingCard: boolean;
  purchasingCardRequested: boolean;
  pushTokens: string[];
  createdAt: Date;
  updatedAt: Date;
}
export type UserDoc = HydratedDocument<IUser>;

const userSchema = new Schema<IUser>(
  {
    medicalName: { type: String, required: true, trim: true, maxlength: 100 },
    ownerName: { type: String, required: true, trim: true, maxlength: 50 },
    address: { type: String, required: true, trim: true, maxlength: 200 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    contactNo: { type: String, required: true, trim: true, match: /^[0-9+\-\s()]+$/ },
    drugLicenseNo: { type: String, required: true, unique: true, uppercase: true, trim: true },
    drugLicenseImage: { type: String, required: true },
    aadharNo: { type: String, trim: true },
    aadharImage: String,
    personalPhoto: String,
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ["medical_owner", "admin"], default: "medical_owner", index: true },
    isVerified: { type: Boolean, default: false },
    approved: { type: Boolean, default: true, index: true },
    declined: { type: Boolean, default: false },
    approvedAt: Date,
    hasPurchasingCard: { type: Boolean, default: false },
    purchasingCardRequested: { type: Boolean, default: false },
    pushTokens: { type: [String], default: [] },
    ...subscriptionFields,
    ...passwordResetFields,
  },
  { timestamps: true },
);

userSchema.index({ accountStatus: 1, paymentStatus: 1 });
userSchema.index({ medicalName: 1 });

userSchema.set("toJSON", {
  transform: hideOnJson(
    "password", "resetPasswordToken", "resetPasswordExpires", "address", "drugLicenseImage",
    "drugLicenseNo", "contactNo", "aadharImage", "aadharNo", "personalPhoto", "pushTokens",
  ),
});

export const User = model<IUser>("User", userSchema);
