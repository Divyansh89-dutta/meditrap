import { timingSafeEqual } from "node:crypto";
import { isValidObjectId, type Types } from "mongoose";
import { need } from "../config/env.js";
import { getPlan, planForStoreProduct, type PlanKey } from "../config/subscriptionPlans.js";
import { BillingEvent } from "../models/BillingEvent.js";
import { Payment } from "../models/Payment.js";
import { Purchaser } from "../models/Purchaser.js";
import { User } from "../models/User.js";
import type { BillingProvider } from "../models/_shared.js";
import { HttpError } from "../utils/errors.js";
import { logEvent } from "../utils/eventLog.js";

/**
 * Store billing (Apple App Store + Google Play) via RevenueCat.
 *
 * Trust model: the device is never trusted. Entitlement changes come only from (a) RevenueCat webhooks,
 * authenticated by a shared Authorization header, or (b) `syncFromRevenueCat`, where the SERVER asks RevenueCat's
 * REST API what the user owns. The app's appUserID is `user:<id>` or `purchaser:<id>`.
 */

type AccountModel = "User" | "Purchaser";
const modelFor = (m: AccountModel) => (m === "Purchaser" ? Purchaser : (User as unknown as typeof Purchaser));

export const appUserIdFor = (model: AccountModel, id: Types.ObjectId | string) => `${model === "Purchaser" ? "purchaser" : "user"}:${String(id)}`;

export function parseAppUserId(raw: string | undefined | null): { model: AccountModel; id: string } | null {
  const m = /^(user|purchaser):([a-f0-9]{24})$/i.exec(raw ?? "");
  return m && isValidObjectId(m[2]) ? { model: m[1]!.toLowerCase() === "purchaser" ? "Purchaser" : "User", id: m[2]! } : null;
}

const PROVIDER: Record<string, BillingProvider> = { APP_STORE: "app_store", MAC_APP_STORE: "app_store", PLAY_STORE: "play_store" };

export function verifyWebhookAuth(header: string | undefined): boolean {
  const expected = Buffer.from(need("REVENUECAT_WEBHOOK_AUTH"));
  const got = Buffer.from(header ?? "");
  return got.length === expected.length && timingSafeEqual(got, expected);
}

// ---------------------------------------------------------------- entitlement changes
export interface Grant {
  provider: BillingProvider;
  planKey: PlanKey;
  /** The store's authoritative expiry. */
  expiresAt: Date;
  autoRenews: boolean;
  transactionId: string;
  /** Minor units (paise for INR). */
  amount: number;
  currency: string;
  at: Date;
}

type Result = "granted" | "ignored" | "refunded" | "updated";

/**
 * Applies a store purchase/renewal. Access end = the later of the current end and the store expiry, so a user who
 * also holds Razorpay time never loses it. First purchase still needs admin verification (same rule as Razorpay).
 */
export async function applyStoreGrant(model: AccountModel, accountId: string, g: Grant): Promise<Result> {
  const Model = modelFor(model);
  const acct = await Model.findById(accountId).select("subscriptionEndDate verifiedAt accountStatus billingEventAt");
  if (!acct) return "ignored";
  if (acct.accountStatus === "rejected") return "ignored"; // a rejected account is not resurrected by a purchase

  const orderId = `rc_${g.transactionId}`;
  // A refunded purchase must not be re-granted by a late or replayed older event for the same transaction.
  if (await Payment.exists({ orderId, status: "refunded" })) return "ignored";
  await Payment.updateOne(
    { orderId },
    { $setOnInsert: { userId: acct._id, userModel: model, orderId, provider: g.provider, paymentId: g.transactionId, amount: Math.max(1, g.amount), currency: g.currency, planKey: g.planKey, status: "captured", webhookVerified: true, verifiedAt: g.at } },
    { upsert: true },
  );

  const end = acct.subscriptionEndDate && acct.subscriptionEndDate > g.expiresAt ? acct.subscriptionEndDate : g.expiresAt;
  await Model.updateOne(
    { _id: acct._id },
    {
      $set: {
        subscriptionPlan: g.planKey,
        subscriptionStartDate: g.at,
        subscriptionEndDate: end,
        planAmount: getPlan(g.planKey).amount,
        paidAt: g.at,
        paymentStatus: "paid",
        // Same rule as Razorpay: only an account an admin has verified before skips re-approval. (A trial account is "active" but unverified.)
        accountStatus: acct.verifiedAt ? "active" : "pending_admin_verification",
        isTrialActive: false,
        paymentRequired: false,
        billingProvider: g.provider,
        autoRenews: g.autoRenews,
        billingEventAt: g.at > (acct.billingEventAt ?? new Date(0)) ? g.at : acct.billingEventAt,
      },
      $unset: { pendingPlanKey: 1 },
    },
  );
  logEvent(acct._id, model, "payment_verified_store", { provider: g.provider, planKey: g.planKey, transactionId: g.transactionId });
  return "granted";
}

async function setAutoRenew(model: AccountModel, accountId: string, provider: BillingProvider, autoRenews: boolean, at: Date): Promise<Result> {
  const Model = modelFor(model);
  // Ignore stale events: only apply if newer than the last one we applied for this account.
  const r = await Model.updateOne(
    { _id: accountId, billingProvider: provider, $or: [{ billingEventAt: { $exists: false } }, { billingEventAt: null }, { billingEventAt: { $lte: at } }] },
    { autoRenews, billingEventAt: at },
  );
  return r.modifiedCount ? "updated" : "ignored";
}

/** Store refund: access ends now, but only if the current time came from that store. */
async function applyRefund(model: AccountModel, accountId: string, provider: BillingProvider, transactionId: string | undefined): Promise<Result> {
  const Model = modelFor(model);
  if (transactionId) await Payment.updateOne({ orderId: `rc_${transactionId}`, status: "captured" }, { status: "refunded" });
  const r = await Model.updateOne({ _id: accountId, billingProvider: provider }, { subscriptionEndDate: new Date(), autoRenews: false });
  logEvent(accountId, model, "payment_refunded", { provider, transactionId });
  return r.modifiedCount ? "refunded" : "ignored";
}

// ---------------------------------------------------------------- webhook
export interface RcEvent {
  id?: string;
  type?: string;
  app_user_id?: string;
  aliases?: string[];
  product_id?: string;
  new_product_id?: string;
  store?: string;
  expiration_at_ms?: number | null;
  purchased_at_ms?: number;
  event_timestamp_ms?: number;
  transaction_id?: string;
  original_transaction_id?: string;
  price_in_purchased_currency?: number;
  currency?: string;
  cancel_reason?: string;
}

const GRANTING = new Set(["INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "UNCANCELLATION", "NON_RENEWING_PURCHASE"]);

/** A worker that took an event and neither finished nor failed cleanly (crash, kill) is considered gone after this long. */
const STALE_LOCK_MS = 2 * 60_000;

/**
 * Processes one RevenueCat event exactly once. The event-id row is a lock: if applying the event FAILS the lock is
 * released (so RevenueCat's retry is processed instead of being dropped as a duplicate); if the process dies mid-way the
 * lock is taken over after STALE_LOCK_MS. Throws only for transient failures (so RevenueCat retries).
 */
export async function handleRevenueCatEvent(ev: RcEvent): Promise<{ result: Result | "duplicate" | "test" }> {
  if (!ev.id || !ev.type) throw new HttpError(400, "Malformed event", "bad_request");
  if (ev.type === "TEST") return { result: "test" };

  try {
    await BillingEvent.create({ eventId: ev.id, type: ev.type, appUserId: ev.app_user_id, eventAt: ev.event_timestamp_ms ? new Date(ev.event_timestamp_ms) : undefined, lockedAt: new Date() });
  } catch (e) {
    if ((e as { code?: number }).code !== 11000) throw e;
    const now = new Date();
    const taken = await BillingEvent.findOneAndUpdate(
      { eventId: ev.id, doneAt: { $exists: false }, lockedAt: { $lt: new Date(now.getTime() - STALE_LOCK_MS) } },
      { lockedAt: now },
    );
    if (!taken) return { result: "duplicate" }; // finished, or another delivery is working on it right now
  }

  try {
    const result = await applyEvent(ev);
    await BillingEvent.updateOne({ eventId: ev.id }, { doneAt: new Date() });
    return { result };
  } catch (e) {
    await BillingEvent.deleteOne({ eventId: ev.id, doneAt: { $exists: false } }).catch(() => undefined);
    throw e;
  }
}

async function applyEvent(ev: RcEvent): Promise<Result> {
  const who = [ev.app_user_id, ...(ev.aliases ?? [])].map(parseAppUserId).find(Boolean);
  const provider = PROVIDER[ev.store ?? ""];
  if (!who || !provider) return "ignored"; // anonymous id, other store (Stripe, promo), or not ours

  const at = new Date(ev.event_timestamp_ms ?? Date.now());
  const txId = ev.transaction_id ?? ev.original_transaction_id;

  if (GRANTING.has(ev.type!)) {
    const planKey = planForStoreProduct(ev.type === "PRODUCT_CHANGE" ? ev.new_product_id ?? ev.product_id : ev.product_id);
    if (!planKey || !ev.expiration_at_ms || !txId) return "ignored";
    return applyStoreGrant(who.model, who.id, {
      provider, planKey, expiresAt: new Date(ev.expiration_at_ms), autoRenews: ev.type !== "NON_RENEWING_PURCHASE", transactionId: txId,
      amount: Math.round((ev.price_in_purchased_currency ?? 0) * 100), currency: (ev.currency ?? "INR").toUpperCase(), at,
    });
  }
  if (ev.type === "CANCELLATION") {
    // CUSTOMER_SUPPORT = the store refunded it. Anything else just turns auto-renew off; access runs to the paid-through date.
    return ev.cancel_reason === "CUSTOMER_SUPPORT" ? applyRefund(who.model, who.id, provider, txId) : setAutoRenew(who.model, who.id, provider, false, at);
  }
  if (ev.type === "EXPIRATION") return setAutoRenew(who.model, who.id, provider, false, at); // access ends by the date already stored
  return "ignored"; // BILLING_ISSUE, TRANSFER, SUBSCRIPTION_PAUSED, ...: no entitlement change
}

// ---------------------------------------------------------------- server-side verification ("sync")
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
/** Test seam: replace the HTTP client so tests never hit RevenueCat. */
export const __setFetchForTests = (f: Fetch) => { fetchImpl = f; };

interface RcSubscription {
  expires_date: string | null;
  purchase_date?: string;
  store?: string;
  store_transaction_id?: string;
  unsubscribe_detected_at?: string | null;
  price?: { amount?: number; currency?: string };
}

/**
 * After a purchase the app calls this; WE ask RevenueCat what the user owns (secret key, server to server) and apply
 * it. This is what makes the new plan active immediately instead of waiting for the webhook.
 */
export async function syncFromRevenueCat(model: AccountModel, accountId: string): Promise<{ active: boolean; planKey: PlanKey | null; expiresAt: Date | null }> {
  const res = await fetchImpl(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserIdFor(model, accountId))}`, {
    headers: { Authorization: `Bearer ${need("REVENUECAT_SECRET_KEY")}`, "Content-Type": "application/json" },
  }).catch(() => null);
  if (!res || !res.ok) throw new HttpError(502, "Could not verify your purchase right now. Please try again in a moment.", "billing_unreachable");

  const body = (await res.json()) as { subscriber?: { subscriptions?: Record<string, RcSubscription> } };
  const now = Date.now();
  let best: { planKey: PlanKey; sub: RcSubscription; expires: Date } | null = null;
  for (const [productId, sub] of Object.entries(body.subscriber?.subscriptions ?? {})) {
    const planKey = planForStoreProduct(productId);
    const expires = sub.expires_date ? new Date(sub.expires_date) : null;
    if (!planKey || !expires || expires.getTime() <= now) continue;
    if (!best || expires > best.expires) best = { planKey, sub, expires };
  }
  if (!best) return { active: false, planKey: null, expiresAt: null };

  const provider = PROVIDER[(best.sub.store ?? "").toUpperCase()];
  if (!provider) return { active: false, planKey: null, expiresAt: null };
  await applyStoreGrant(model, accountId, {
    provider, planKey: best.planKey, expiresAt: best.expires, autoRenews: !best.sub.unsubscribe_detected_at,
    transactionId: best.sub.store_transaction_id ?? `${best.planKey}:${best.sub.purchase_date ?? best.expires.toISOString()}`,
    amount: Math.round((best.sub.price?.amount ?? 0) * 100), currency: (best.sub.price?.currency ?? "INR").toUpperCase(), at: new Date(),
  });
  return { active: true, planKey: best.planKey, expiresAt: best.expires };
}

/**
 * Account deletion: remove the RevenueCat customer record (their purchase history is personal data). This does NOT
 * cancel a store subscription: only the user can do that in the App Store / Google Play, which the app tells them.
 * Best effort: a failure is logged, never blocks the deletion.
 */
export async function deleteRevenueCatSubscriber(model: AccountModel, accountId: string): Promise<void> {
  try {
    const res = await fetchImpl(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserIdFor(model, accountId))}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${need("REVENUECAT_SECRET_KEY")}` },
    });
    if (!res.ok && res.status !== 404) console.warn(`[billing] RevenueCat subscriber delete returned ${res.status}`);
  } catch (e) {
    console.warn("[billing] RevenueCat subscriber delete failed:", e instanceof Error ? e.message : e);
  }
}
