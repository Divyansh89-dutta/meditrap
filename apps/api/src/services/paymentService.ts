import { createHmac, timingSafeEqual } from "node:crypto";
import type { Types } from "mongoose";
import { env, need } from "../config/env.js";
import { getRazorpay } from "../config/razorpay.js";
import { getPlan, isPlanKey, type PlanKey } from "../config/subscriptionPlans.js";
import { canTransition, Payment, type PaymentDoc, type PaymentState } from "../models/Payment.js";
import { Purchaser } from "../models/Purchaser.js";
import { User } from "../models/User.js";
import type { Role } from "../models/roles.js";
import { conflict, forbidden, HttpError, notFound } from "../utils/errors.js";
import { logEvent } from "../utils/eventLog.js";
import type { AccountDoc, SubscriptionDoc } from "./accountService.js";

const DAY_MS = 86_400_000;
/** A not-yet-paid order for the same plan is reused for this long (stops double-taps creating orphan orders). */
const ORDER_REUSE_MS = 30 * 60 * 1000;

const modelFor = (m: "User" | "Purchaser") => (m === "Purchaser" ? Purchaser : (User as unknown as typeof Purchaser));

const hmacHex = (secret: string, data: string | Buffer) => createHmac("sha256", secret).update(data).digest("hex");
function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex"), y = Buffer.from(b, "hex");
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
}

export interface OrderResponse {
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  plan: { key: PlanKey; label: string; amount: number; durationInDays: number };
}

// ---------------------------------------------------------------- create order
/** Razorpay is optional (store billing is the main path). Without its keys, direct payments are simply off. */
const requireRazorpay = () => {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) throw new HttpError(503, "Direct payments are not available.", "payments_disabled");
};

export async function createOrder(account: AccountDoc, role: Role, planKey: PlanKey): Promise<OrderResponse> {
  requireRazorpay();
  const acct = account as SubscriptionDoc;
  if (acct.accountStatus === "rejected") throw forbidden("Your account has been rejected. Please contact support.", "account_rejected");
  if (acct.accountStatus === "pending_admin_verification")
    throw conflict("Your payment was received and is awaiting admin verification.");

  const plan = getPlan(planKey);
  const userModel = role === "purchaser" ? "Purchaser" : "User";
  const out = (orderId: string): OrderResponse => ({
    orderId, amount: plan.amount, currency: "INR", keyId: need("RAZORPAY_KEY_ID"),
    plan: { key: plan.key, label: plan.label, amount: plan.amount, durationInDays: plan.durationInDays },
  });

  const recent = await Payment.findOne({
    userId: acct._id, planKey, status: "created", createdAt: { $gt: new Date(Date.now() - ORDER_REUSE_MS) },
  }).sort({ createdAt: -1 });
  if (recent) return out(recent.orderId);

  const order = await getRazorpay().orders.create({
    amount: plan.amount, currency: "INR",
    receipt: `r_${String(acct._id).slice(-8)}_${Date.now().toString().slice(-8)}`, // <= 40 chars
    notes: { planKey, userId: String(acct._id), role },
  });
  await Payment.create({ userId: acct._id, userModel, orderId: order.id, amount: plan.amount, currency: "INR", planKey });
  // Kept on the account only as a hint; the Payment document is the source of truth.
  await modelFor(userModel).updateOne({ _id: acct._id }, { razorpayOrderId: order.id, pendingPlanKey: planKey, planAmount: plan.amount });
  logEvent(acct._id, userModel, "payment_initiated", { orderId: order.id, planKey, amount: plan.amount });
  return out(order.id);
}

// ---------------------------------------------------------------- apply subscription
/**
 * Grants the plan bought by `payment`. Plan, amount and duration come from the Payment record
 * (never from mutable state on the account). Renewals stack on any unexpired time.
 */
export async function applySubscription(payment: PaymentDoc, now = new Date()): Promise<void> {
  if (!isPlanKey(payment.planKey)) throw new Error(`Unknown plan on payment ${payment.orderId}`);
  const plan = getPlan(payment.planKey);
  const Model = modelFor(payment.userModel);
  const acct = await Model.findById(payment.userId).select("subscriptionEndDate verifiedAt");
  if (!acct) return; // account deleted after paying; the Payment record is kept for the books

  const base = acct.subscriptionEndDate && acct.subscriptionEndDate > now ? acct.subscriptionEndDate : now;
  await Model.updateOne(
    { _id: acct._id },
    {
      $set: {
        subscriptionPlan: plan.key,
        subscriptionStartDate: now,
        subscriptionEndDate: new Date(base.getTime() + plan.durationInDays * DAY_MS),
        planAmount: plan.amount,
        paidAt: now,
        paymentStatus: "paid",
        razorpayOrderId: payment.orderId,
        razorpayPaymentId: payment.paymentId,
        // First payment must be verified by an admin; renewals of an already-verified account stay active.
        accountStatus: acct.verifiedAt ? "active" : "pending_admin_verification",
        isTrialActive: false,
        paymentRequired: false,
        billingProvider: "razorpay",
        autoRenews: false,
      },
      $unset: { pendingPlanKey: 1 },
    },
  );
}

// ---------------------------------------------------------------- capture (shared by verify + webhook)
type Source = "client" | "webhook";

/**
 * created|authorized|failed -> captured, exactly once. The conditional update is the idempotency
 * lock: of N concurrent verify/webhook calls only one wins and applies the subscription.
 */
async function capture(payment: PaymentDoc, paymentId: string, source: Source, signature?: string): Promise<{ applied: boolean; payment: PaymentDoc }> {
  const won = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $in: ["created", "authorized", "failed"] } },
    { $set: { status: "captured", paymentId, verifiedAt: new Date(), ...(signature && { signature }), ...(source === "webhook" && { webhookVerified: true }) }, $unset: { failureReason: 1 } },
    { new: true },
  );
  if (!won) {
    // Already captured (the other path got there first): just record that this source confirmed it too.
    const cur = await Payment.findOneAndUpdate(
      { _id: payment._id, status: "captured" },
      { $set: { ...(source === "webhook" && { webhookVerified: true }), ...(signature && { signature }) } },
      { new: true },
    );
    return { applied: false, payment: cur ?? payment };
  }
  await applySubscription(won);
  logEvent(won.userId, won.userModel, source === "webhook" ? "payment_verified_webhook" : "payment_verified_signature", {
    orderId: won.orderId, paymentId, planKey: won.planKey,
  });
  return { applied: true, payment: won };
}

// ---------------------------------------------------------------- client verify
export async function verifyPayment(
  userId: Types.ObjectId, input: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string },
) {
  requireRazorpay();
  const payment = await Payment.findOne({ orderId: input.razorpay_order_id });
  // Same answer for "no such order" and "someone else's order": don't reveal which exists.
  if (!payment || String(payment.userId) !== String(userId)) throw notFound("Order not found");

  const expected = hmacHex(need("RAZORPAY_KEY_SECRET"), `${input.razorpay_order_id}|${input.razorpay_payment_id}`);
  if (!safeEqualHex(expected, input.razorpay_signature)) {
    logEvent(userId, payment.userModel, "payment_failed", { reason: "signature_mismatch", orderId: payment.orderId });
    throw new HttpError(400, "Payment verification failed", "signature_invalid");
  }
  return capture(payment, input.razorpay_payment_id, "client", input.razorpay_signature);
}

// ---------------------------------------------------------------- webhook
interface RzEvent {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; error_description?: string } };
    order?: { entity?: { id?: string } };
    refund?: { entity?: { payment_id?: string; amount?: number } };
  };
}

export function verifyWebhookSignature(raw: Buffer | string, signature: string | undefined): boolean {
  if (!signature) return false;
  return safeEqualHex(hmacHex(need("RAZORPAY_WEBHOOK_SECRET"), raw), signature);
}

const transition = (p: PaymentDoc, to: PaymentState) => canTransition(p.status, to);

/** Throws only for transient failures (so Razorpay retries); everything else is acknowledged. */
export async function handleWebhook(raw: Buffer, signature: string | undefined): Promise<void> {
  if (!env.RAZORPAY_WEBHOOK_SECRET) throw new HttpError(404, "Not found", "not_found"); // not configured: behave as if the route does not exist
  if (!verifyWebhookSignature(raw, signature)) throw new HttpError(400, "Invalid webhook signature", "signature_invalid");
  const ev = JSON.parse(raw.toString("utf8")) as RzEvent;
  const pay = ev.payload?.payment?.entity;
  const orderId = pay?.order_id ?? ev.payload?.order?.entity?.id;

  // Refund events carry only the payment id; everything else carries the order id.
  let payment = orderId ? await Payment.findOne({ orderId }) : null;
  if (!payment && ev.payload?.refund?.entity?.payment_id) payment = await Payment.findOne({ paymentId: ev.payload.refund.entity.payment_id });
  if (!payment) return; // not an order we created (shared Razorpay account) -> acknowledge and ignore

  switch (ev.event) {
    case "payment.captured":
    case "order.paid": {
      if (pay?.id === undefined) return;
      // The webhook is the source of truth: amount and currency must match what we asked Razorpay to charge.
      if (pay.amount !== payment.amount || (pay.currency ?? "INR") !== payment.currency) {
        logEvent(payment.userId, payment.userModel, "payment_failed", { reason: "amount_mismatch", orderId: payment.orderId, got: pay.amount });
        return;
      }
      await capture(payment, pay.id, "webhook");
      return;
    }
    case "payment.failed": {
      if (!transition(payment, "failed")) return; // never downgrade captured/refunded
      await Payment.updateOne({ _id: payment._id, status: { $in: ["created", "authorized"] } }, { status: "failed", failureReason: pay?.error_description?.slice(0, 200), ...(pay?.id && { paymentId: pay.id }) });
      logEvent(payment.userId, payment.userModel, "payment_failed", { orderId: payment.orderId, reason: "gateway_failed" });
      return;
    }
    case "refund.processed":
    case "payment.refunded": {
      if (!transition(payment, "refunded")) return;
      await Payment.updateOne({ _id: payment._id, status: "captured" }, { status: "refunded" });
      // Full refund ends access now; a partial refund keeps it (admin can decide).
      const refunded = ev.payload?.refund?.entity?.amount ?? payment.amount;
      if (refunded >= payment.amount) await modelFor(payment.userModel).updateOne({ _id: payment.userId }, { subscriptionEndDate: new Date() });
      logEvent(payment.userId, payment.userModel, "payment_refunded", { orderId: payment.orderId, amount: refunded });
      return;
    }
    default:
      return;
  }
}
