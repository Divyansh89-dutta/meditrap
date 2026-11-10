import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import { hideOnJson, passwordResetFields, subscriptionFields, type IPasswordReset, type ISubscription } from "./_shared.js";

export interface IPurchaser extends ISubscription, IPasswordReset {
  _id: Types.ObjectId;
  fullName: string;
  address: string;
  contactNo: string;
  email: string;
  password: string;
  aadharImage: string;
  photo: string;
  photoPublicId?: string;
  approved: boolean;
  verified: boolean;
  purchasingCardRequested: boolean;
  createdBy?: Types.ObjectId;
  pushTokens: string[];
  createdAt: Date;
  updatedAt: Date;
}
export type PurchaserDoc = HydratedDocument<IPurchaser>;

const purchaserSchema = new Schema<IPurchaser>(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    address: { type: String, required: true, trim: true, maxlength: 200 },
    contactNo: { type: String, required: true, trim: true, maxlength: 20 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    password: { type: String, required: true, select: false },
    aadharImage: { type: String, required: true },
    photo: { type: String, required: true },
    photoPublicId: { type: String, trim: true },
    approved: { type: Boolean, default: true, index: true },
    verified: { type: Boolean, default: false },
    purchasingCardRequested: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", index: true },
    pushTokens: { type: [String], default: [] },
    ...subscriptionFields,
    ...passwordResetFields,
  },
  { timestamps: true },
);

purchaserSchema.index({ accountStatus: 1, paymentStatus: 1 });
purchaserSchema.set("toJSON", {
  transform: hideOnJson("password", "resetPasswordToken", "resetPasswordExpires", "aadharImage", "pushTokens"),
});

export const Purchaser = model<IPurchaser>("Purchaser", purchaserSchema);
