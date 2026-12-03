import { Schema, type Types } from "mongoose";

export const ACCOUNT_STATUS = ["pending_payment", "pending_admin_verification", "active", "rejected"] as const;
export const PAYMENT_STATUS = ["unpaid", "paid", "failed"] as const;
export const SUBSCRIPTION_PLAN_VALUES = ["monthly", "quarterly", "yearly"] as const;

export const BILLING_PROVIDERS = ["razorpay", "app_store", "play_store"] as const;
export type BillingProvider = (typeof BILLING_PROVIDERS)[number];
export type AccountStatus = (typeof ACCOUNT_STATUS)[number];
export type AccountPaymentStatus = (typeof PAYMENT_STATUS)[number];

export interface ISubscription {
  accountStatus: AccountStatus;
  paymentStatus: AccountPaymentStatus;
  subscriptionPlan?: (typeof SUBSCRIPTION_PLAN_VALUES)[number] | null;
  subscriptionStartDate?: Date | null;
  subscriptionEndDate?: Date | null;
  planAmount?: number;
  paidAt?: Date | null;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  /** Who the current subscription time came from; drives "Manage in the App Store/Google Play" in the app. */
  billingProvider?: BillingProvider | null;
  /** Store subscriptions auto-renew until cancelled in the store. Razorpay plans never do. */
  autoRenews?: boolean;
  /** Timestamp of the last store billing event applied (ignores out-of-order deliveries). */
  billingEventAt?: Date;
  /**
   * Expiry reminders already sent for the CURRENT subscription period (`forEndDate`). A renewal changes the end date,
   * which starts a fresh set. Written only by services/subscriptionReminder.ts; never sent to clients.
   */
  lastSubscriptionReminder?: { forEndDate: Date; tier: number; sentAt: Date; tiers: number[] };
  pendingPlanKey?: string;
  verifiedAt?: Date;
  verifiedBy?: Types.ObjectId;
  trialStartDate?: Date;
  trialEndDate?: Date;
  isTrialActive: boolean;
  paymentRequired: boolean;
}

export interface IPasswordReset {
  resetPasswordToken?: string;
  resetPasswordExpires?: Date;
}

/** Schema fragment shared by User and Purchaser. paymentStatus defaults to "unpaid" (old app defaulted to "paid"). */
const reminderSchema = new Schema({ forEndDate: Date, tier: Number, sentAt: Date, tiers: [Number] }, { _id: false });

export const subscriptionFields = {
  accountStatus: { type: String, enum: ACCOUNT_STATUS, default: "active", index: true },
  paymentStatus: { type: String, enum: PAYMENT_STATUS, default: "unpaid" },
  subscriptionPlan: { type: String, enum: [...SUBSCRIPTION_PLAN_VALUES, null], default: null },
  subscriptionStartDate: { type: Date, default: null },
  subscriptionEndDate: { type: Date, default: null, index: true },
  planAmount: Number,
  paidAt: { type: Date, default: null },
  razorpayOrderId: { type: String, trim: true, index: true, sparse: true },
  razorpayPaymentId: { type: String, trim: true },
  billingProvider: { type: String, enum: [...BILLING_PROVIDERS, null], default: null },
  autoRenews: { type: Boolean, default: false },
  billingEventAt: Date,
  lastSubscriptionReminder: { type: reminderSchema, default: undefined, select: false },
  pendingPlanKey: { type: String, trim: true },
  verifiedAt: Date,
  verifiedBy: { type: Schema.Types.ObjectId, ref: "User" },
  trialStartDate: Date,
  trialEndDate: Date,
  isTrialActive: { type: Boolean, default: false },
  paymentRequired: { type: Boolean, default: false },
} as const;

export const passwordResetFields = {
  resetPasswordToken: { type: String, select: false },
  resetPasswordExpires: { type: Date, select: false },
} as const;

/** toJSON transform factory: drops the given keys plus __v. */
export const hideOnJson =
  (...keys: string[]) =>
  (_doc: unknown, ret: object) => {
    const r = ret as Record<string, unknown>;
    for (const k of keys) delete r[k];
    delete r.__v;
    return r;
  };
