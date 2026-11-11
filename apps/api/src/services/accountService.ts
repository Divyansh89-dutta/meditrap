import { isValidObjectId, type Types } from "mongoose";
import { User, type UserDoc } from "../models/User.js";
import { Stockist, type StockistDoc } from "../models/Stockist.js";
import { Purchaser, type PurchaserDoc } from "../models/Purchaser.js";
import { Staff, type StaffDoc } from "../models/Staff.js";
import { MODEL_FOR_ROLE, SUBSCRIPTION_ROLES, type AuthPrincipal, type Role } from "../models/roles.js";
import { checkTrialStatus } from "../utils/trialStatus.js";

export type AccountDoc = UserDoc | StockistDoc | PurchaserDoc | StaffDoc;
export type SubscriptionDoc = UserDoc | PurchaserDoc;

export const hasSubscription = (role: Role): role is (typeof SUBSCRIPTION_ROLES)[number] =>
  (SUBSCRIPTION_ROLES as readonly string[]).includes(role);

/** Looks an account up by id. Never selects the password. */
export async function findAccountById(role: Role, id: string): Promise<AccountDoc | null> {
  if (!isValidObjectId(id)) return null;
  let doc: AccountDoc | null;
  if (role === "stockist") doc = (await Stockist.findById(id)) as StockistDoc | null;
  else if (role === "purchaser") doc = (await Purchaser.findById(id)) as PurchaserDoc | null;
  else if (role === "staff") doc = (await Staff.findById(id)) as StaffDoc | null;
  else {
    const u = (await User.findById(id)) as UserDoc | null;
    doc = u && u.role === role ? u : null;
  }
  return doc;
}

/** Login lookup: email + role, with the password hash selected. */
export async function findAccountForLogin(email: string, role: Role): Promise<AccountDoc | null> {
  const q = { email: email.toLowerCase() };
  let doc: AccountDoc | null;
  if (role === "stockist") doc = (await Stockist.findOne(q).select("+password")) as StockistDoc | null;
  else if (role === "purchaser") doc = (await Purchaser.findOne(q).select("+password")) as PurchaserDoc | null;
  else if (role === "staff") doc = (await Staff.findOne(q).select("+password")) as StaffDoc | null;
  else doc = (await User.findOne({ ...q, role }).select("+password")) as UserDoc | null;
  return doc;
}

export const toPrincipal = (doc: AccountDoc, role: Role): AuthPrincipal => {
  const base = { _id: doc._id as Types.ObjectId, email: doc.email ?? undefined };
  switch (role) {
    case "stockist": return { ...base, role, model: "Stockist" };
    case "purchaser": return { ...base, role, model: "Purchaser" };
    case "staff": return { ...base, role, model: "Staff" };
    default: return { ...base, role, model: MODEL_FOR_ROLE[role] as "User" };
  }
};

export interface AccessDenial {
  code:
    | "account_declined" | "pending_approval" | "account_rejected"
    | "payment_required" | "trial_expired" | "subscription_expired" | "pending_admin_verification";
  message: string;
  accountStatus?: string;
  trialEndDate?: Date | null;
  subscriptionEndDate?: Date | null;
  /** Whether login may still hand out tokens (so the app can open the payment flow). */
  issueTokens: boolean;
}

/** Approval gate (all roles). Checked at login and on every authenticated request. */
export function checkApproval(role: Role, doc: AccountDoc): AccessDenial | null {
  const deny = (code: AccessDenial["code"], message: string): AccessDenial => ({ code, message, issueTokens: false });
  if (role === "stockist") {
    const s = doc as StockistDoc;
    if (s.status === "declined" || s.declined) return deny("account_declined", "Your registration was declined.");
    if (s.status !== "approved") return deny("pending_approval", "Your account is awaiting admin approval.");
  } else if (role === "staff") {
    const s = doc as StaffDoc;
    if (s.approvalStatus === "declined") return deny("account_declined", "Your request was declined by your organisation.");
    if (s.approvalStatus !== "approved") return deny("pending_approval", "Your account is awaiting approval from your organisation.");
  } else if (role === "medical_owner" || role === "purchaser") {
    const a = doc as SubscriptionDoc;
    if ((a as { declined?: boolean }).declined === true || a.approved === false) return deny("account_declined", "Your account has been declined. Please contact support.");
  }
  return null;
}

/** The model of a loaded document (all four account models are mongoose models; only the two subscription ones reach here). */
type SubModel = {
  updateOne(filter: object, update: object): Promise<{ modifiedCount: number }>;
  findById(id: unknown): Promise<SubscriptionDoc | null>;
};

/**
 * Subscription / trial gate for medical_owner and purchaser.
 * Single source of truth for login AND requireActiveAccount. Persists lazy state flips.
 *
 * Every write here is a conditional update on what the DATABASE says right now, never a save() of the copy we loaded:
 * a payment or webhook can land between our read and our write, and a blind save would overwrite the grant with
 * "pending_payment". When a write finds the account has moved on, we re-read and decide again.
 */
export async function checkSubscription(role: Role, doc: AccountDoc, now = new Date(), retry = true): Promise<AccessDenial | null> {
  if (!hasSubscription(role)) return null;
  const a = doc as SubscriptionDoc;
  const model = a.constructor as unknown as SubModel;
  const base = { accountStatus: a.accountStatus, subscriptionEndDate: a.subscriptionEndDate ?? null, issueTokens: true };
  const unpaid: AccessDenial = { ...base, code: "payment_required", message: "Please complete your subscription payment to continue." };
  /** The stored account changed under us: decide again from the fresh copy, once. If it still will not settle, fail closed. */
  const again = async () => {
    if (!retry) return unpaid;
    const fresh = await model.findById(a._id);
    return fresh ? checkSubscription(role, fresh, now, false) : unpaid;
  };

  if (a.accountStatus === "rejected")
    return { ...base, code: "account_rejected", message: "Your account has been rejected. Please contact support.", issueTokens: false };
  if (a.accountStatus === "pending_admin_verification")
    return { ...base, code: "pending_admin_verification", message: "Payment received. Your account is awaiting admin verification." };

  /** Flips to pending_payment only if the stored account still looks expired. Returns false when it no longer does. */
  const flipToPayment = async (stillExpired: object) =>
    (await model.updateOne(
      { _id: a._id, accountStatus: "active", ...stillExpired },
      { $set: { isTrialActive: false, paymentRequired: true, accountStatus: "pending_payment" } },
    )).modifiedCount > 0;

  if (a.accountStatus === "pending_payment") {
    // A future end date here can only come from a lost race (a payment landed while another request was flipping the
    // account). Repair it instead of keeping a paying customer locked out.
    if (a.subscriptionEndDate && a.subscriptionEndDate.getTime() > now.getTime()) {
      const next = a.verifiedAt ? "active" : "pending_admin_verification";
      await model.updateOne(
        { _id: a._id, accountStatus: "pending_payment", subscriptionEndDate: { $gt: now } },
        { $set: { accountStatus: next, paymentRequired: false } },
      );
      const fresh = await model.findById(a._id);
      if (fresh && fresh.accountStatus !== "pending_payment") return checkSubscription(role, fresh, now, false);
    }
    return unpaid;
  }

  // accountStatus === "active"
  if (a.subscriptionEndDate) {
    if (a.subscriptionEndDate.getTime() < now.getTime()) {
      if (!(await flipToPayment({ subscriptionEndDate: { $lt: now } }))) return again(); // renewed meanwhile
      return { ...base, accountStatus: "pending_payment", code: "subscription_expired", message: "Your subscription has expired. Please renew to continue." };
    }
    return null;
  }

  const trial = checkTrialStatus(a, now);
  if (trial.applicable && trial.trialActive) return null;
  if (trial.applicable) {
    if (!(await flipToPayment({ subscriptionEndDate: null }))) return again();
    return { ...base, accountStatus: "pending_payment", trialEndDate: trial.trialEndDate, code: "trial_expired", message: "Your 90-day free trial has ended. Please subscribe to continue." };
  }
  // Active with neither trial nor subscription: treat as unpaid.
  if (!(await flipToPayment({ subscriptionEndDate: null }))) return again();
  return { ...unpaid, accountStatus: "pending_payment" };
}
