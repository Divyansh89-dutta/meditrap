import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import { hideOnJson, passwordResetFields, type IPasswordReset } from "./_shared.js";

export interface IStaff extends IPasswordReset {
  _id: Types.ObjectId;
  fullName: string;
  contact: string;
  email: string;
  address?: string;
  /** Cloudinary authenticated-asset refs. */
  image?: string;
  aadharCard?: string;
  imagePublicId?: string;
  aadharPublicId?: string;
  password: string;
  approved: boolean;
  approvalStatus: "pending" | "approved" | "declined";
  workForType: "stockist" | "medical";
  workForId: Types.ObjectId;
  workForName: string;
  approvedAt?: Date;
  approvedBy?: Types.ObjectId;
  declinedAt?: Date;
  declinedBy?: Types.ObjectId;
  currentWorkingPlace?: string;
  isFresher: boolean;
  stockist?: Types.ObjectId;
  pushTokens: string[];
  createdAt: Date;
  updatedAt: Date;
}
export type StaffDoc = HydratedDocument<IStaff>;

const staffSchema = new Schema<IStaff>(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    contact: { type: String, required: true, trim: true, maxlength: 20 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    address: { type: String, trim: true, maxlength: 200 },
    image: String,
    aadharCard: String,
    imagePublicId: String,
    aadharPublicId: String,
    password: { type: String, required: true, select: false },
    // Staff must be approved by their workplace (old app auto-approved).
    approved: { type: Boolean, default: false },
    approvalStatus: { type: String, enum: ["pending", "approved", "declined"], default: "pending", index: true },
    workForType: { type: String, enum: ["stockist", "medical"], required: true },
    workForId: { type: Schema.Types.ObjectId, required: true, index: true },
    workForName: { type: String, trim: true, required: true },
    approvedAt: Date,
    approvedBy: Schema.Types.ObjectId,
    declinedAt: Date,
    declinedBy: Schema.Types.ObjectId,
    currentWorkingPlace: { type: String, trim: true },
    isFresher: { type: Boolean, default: false },
    stockist: { type: Schema.Types.ObjectId, ref: "Stockist" },
    pushTokens: { type: [String], default: [] },
    ...passwordResetFields,
  },
  { timestamps: true },
);

staffSchema.index({ workForType: 1, workForId: 1, approvalStatus: 1 });
staffSchema.set("toJSON", {
  transform: hideOnJson(
    "password", "resetPasswordToken", "resetPasswordExpires", "aadharCard", "address",
    "imagePublicId", "aadharPublicId", "pushTokens",
  ),
});

export const Staff = model<IStaff>("Staff", staffSchema);
