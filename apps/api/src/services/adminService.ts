import type { Types } from "mongoose";
import type { PurchaserDoc } from "../models/Purchaser.js";
import type { UserDoc } from "../models/User.js";
import { badRequest } from "../utils/errors.js";

/**
 * Admin approval of a medical owner / purchaser. After payment the account sits in
 * `pending_admin_verification`; approving it activates the subscription.
 */
export async function approveAccount(doc: UserDoc | PurchaserDoc, adminId: Types.ObjectId): Promise<void> {
  if (doc.accountStatus === "pending_admin_verification") {
    if (doc.paymentStatus !== "paid") throw badRequest("Payment has not been confirmed for this account");
    doc.accountStatus = "active";
    doc.verifiedAt = new Date();
    doc.verifiedBy = adminId;
  } else if (doc.accountStatus === "rejected") {
    doc.accountStatus = "active"; // requireActiveAccount re-applies the trial/subscription gate
  }
  doc.approved = true;
  if ("declined" in doc) doc.declined = false;
  if ("verified" in doc) doc.verified = true;
  if ("approvedAt" in doc) doc.approvedAt = new Date();
  await doc.save();
}

export async function declineAccount(doc: UserDoc | PurchaserDoc): Promise<void> {
  doc.approved = false;
  doc.accountStatus = "rejected";
  if ("declined" in doc) doc.declined = true;
  await doc.save();
}
