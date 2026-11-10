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

/**
 * Subscription / trial gate for medical_owner and purchaser.
 * Single source of truth for login AND requireActiveAccount. Persists lazy state flips.
 */
export async function checkSubscription(role: Role, doc: AccountDoc, now = new Date()): Promise<AccessDenial | null> {
  if (!hasSubscription(role)) return null;
  const a = doc as SubscriptionDoc;
  const base = { accountStatus: a.accountStatus, subscriptionEndDate: a.subscriptionEndDate ?? null, issueTokens: true };

  if (a.accountStatus === "rejected")
    return { ...base, code: "account_rejected", message: "Your account has been rejected. Please contact support.", issueTokens: false };
  if (a.accountStatus === "pending_admin_verification")
    return { ...base, code: "pending_admin_verification", message: "Payment received. Your account is awaiting admin verification." };

  const flipToPayment = async () => {
    a.isTrialActive = false;
    a.paymentRequired = true;
    a.accountStatus = "pending_payment";
    await a.save();
  };

  if (a.accountStatus === "pending_payment")
    return { ...base, code: "payment_required", message: "Please complete your subscription payment to continue." };

  // accountStatus === "active"
  if (a.subscriptionEndDate) {
    if (a.subscriptionEndDate.getTime() < now.getTime()) {
      await flipToPayment();
      return { ...base, accountStatus: "pending_payment", code: "subscription_expired", message: "Your subscription has expired. Please renew to continue." };
    }
    return null;
  }

  const trial = checkTrialStatus(a, now);
  if (trial.applicable && trial.trialActive) return null;
  if (trial.applicable) {
    await flipToPayment();
    return { ...base, accountStatus: "pending_payment", trialEndDate: trial.trialEndDate, code: "trial_expired", message: "Your 90-day free trial has ended. Please subscribe to continue." };
  }
  // Active with neither trial nor subscription: treat as unpaid.
  await flipToPayment();
  return { ...base, accountStatus: "pending_payment", code: "payment_required", message: "Please complete your subscription payment to continue." };
}
