import { Schema, model, type HydratedDocument, type Types } from "mongoose";

export const PAYMENT_STATES = ["created", "authorized", "captured", "failed", "refunded"] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];

/** Allowed transitions. `captured`/`failed` are never overwritten by an earlier-state event. */
export const PAYMENT_TRANSITIONS: Record<PaymentState, readonly PaymentState[]> = {
  created: ["authorized", "captured", "failed"],
  authorized: ["captured", "failed"],
  captured: ["refunded"],
  failed: ["captured"], // Razorpay allows a retry on the same order to succeed
  refunded: [],
};

export const PAYMENT_PROVIDERS = ["razorpay", "app_store", "play_store"] as const;

export interface IPayment {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  userModel: "User" | "Purchaser";
  /** Razorpay: the order id. Store purchases: `rc_<store transaction id>`. Unique either way. */
  orderId: string;
  provider: (typeof PAYMENT_PROVIDERS)[number];
  paymentId?: string;
  /** Paise. */
  amount: number;
  currency: string;
  planKey: string;
  status: PaymentState;
  signature?: string;
  webhookVerified: boolean;
  verifiedAt?: Date;
  failureReason?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}
export type PaymentDoc = HydratedDocument<IPayment>;

const paymentSchema = new Schema<IPayment>(
  {
    userId: { type: Schema.Types.ObjectId, required: true, refPath: "userModel" },
    userModel: { type: String, enum: ["User", "Purchaser"], required: true },
    orderId: { type: String, required: true, unique: true },
    provider: { type: String, enum: PAYMENT_PROVIDERS, default: "razorpay", index: true },
    paymentId: { type: String, index: true, sparse: true },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, default: "INR" },
    planKey: { type: String, required: true },
    status: { type: String, enum: PAYMENT_STATES, default: "created" },
    signature: String,
    webhookVerified: { type: Boolean, default: false },
    verifiedAt: Date,
    failureReason: String,
    metadata: Schema.Types.Mixed,
  },
  { timestamps: true },
);

paymentSchema.index({ userId: 1, status: 1 });
paymentSchema.index({ createdAt: -1 });

export const canTransition = (from: PaymentState, to: PaymentState) => PAYMENT_TRANSITIONS[from].includes(to);

export const Payment = model<IPayment>("Payment", paymentSchema);
