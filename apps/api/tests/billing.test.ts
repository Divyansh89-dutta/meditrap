import { jest } from "@jest/globals";
import type { Express } from "express";
import request from "supertest";
import { __setFetchForTests, appUserIdFor, parseAppUserId } from "../src/services/billingService.js";
import { DAY, M, check, client, loadApp, mk, startDb, stopDb, token } from "./helpers.js";

const AUTH = "Bearer rc_webhook_test";
let app: Express, api: ReturnType<typeof client>;
let seq = 0;

beforeAll(async () => {
  await startDb();
  app = await loadApp();
  api = client(app);
});
afterAll(stopDb);

const ev = (over: Record<string, unknown>) => ({
  id: `evt_${++seq}`, type: "INITIAL_PURCHASE", store: "APP_STORE", product_id: "meditrap_monthly",
  transaction_id: `tx_${seq}`, event_timestamp_ms: Date.now(), purchased_at_ms: Date.now(),
  expiration_at_ms: Date.now() + 30 * DAY, price_in_purchased_currency: 299, currency: "INR", ...over,
});
const hook = (event: object, auth: string | null = AUTH) => {
  let r = request(app).post("/api/billing/revenuecat/webhook");
  if (auth !== null) r = r.set("Authorization", auth);
  return r.send({ event });
};
const owner = async (email: string, over: object = {}) => {
  const u = await mk.owner(email, over);
  return { u, uid: appUserIdFor("User", u._id) };
};
const daysLeft = async (id: unknown) => Math.round(((await M.User.findById(id))?.subscriptionEndDate?.getTime() ?? 0) - Date.now()) / DAY;

describe("app user ids", () => {
  it("round-trip, and reject anything that isn't ours", () => {
    const id = "64b000000000000000000001";
    check("user", JSON.stringify(parseAppUserId(`user:${id}`)) === JSON.stringify({ model: "User", id }));
    check("purchaser", parseAppUserId(`purchaser:${id}`)?.model === "Purchaser");
    check("rejects", !parseAppUserId("$RCAnonymousID:abc") && !parseAppUserId(`admin:${id}`) && !parseAppUserId("user:xyz") && !parseAppUserId(undefined));
  });
});

describe("webhook authentication", () => {
  it("rejects missing and wrong Authorization; accepts the configured value", async () => {
    check("none", (await hook(ev({}), null)).status === 401);
    check("wrong", (await hook(ev({}), "Bearer nope")).status === 401);
    check("TEST event acked", (await hook({ id: "t", type: "TEST" })).body.result === "test");
    check("missing event body", (await request(app).post("/api/billing/revenuecat/webhook").set("Authorization", AUTH).send({})).status === 400);
  });
  it("a bad auth never changes an account", async () => {
    const { u, uid } = await owner("noauth@x.com");
    await hook(ev({ app_user_id: uid }), "Bearer nope");
    check("untouched", (await M.User.findById(u._id))?.paymentStatus === "unpaid");
  });
});

describe("purchases", () => {
  it("first purchase: store expiry is authoritative, awaits admin verification, Payment recorded", async () => {
    const { u, uid } = await owner("first@x.com");
    const exp = Date.now() + 30 * DAY;
    const r = await hook(ev({ app_user_id: uid, expiration_at_ms: exp, transaction_id: "tx_first" }));
    const d = await M.User.findById(u._id);
    check("granted", r.body.result === "granted", r.body);
    check("fields", d?.subscriptionPlan === "monthly" && d.paymentStatus === "paid" && d.accountStatus === "pending_admin_verification" && d.billingProvider === "app_store" && d.autoRenews === true && !d.isTrialActive, d);
    check("end = store expiry", Math.abs(d!.subscriptionEndDate!.getTime() - exp) < 1000);
    const p = await M.Payment.findOne({ orderId: "rc_tx_first" });
    check("Payment", p?.provider === "app_store" && p.status === "captured" && p.amount === 29_900 && p.currency === "INR" && String(p.userId) === String(u._id));
  });

  it("Google Play purchases are recorded as play_store", async () => {
    const { u, uid } = await owner("play@x.com");
    await hook(ev({ app_user_id: uid, store: "PLAY_STORE", product_id: "meditrap_yearly", transaction_id: "GPA.1" }));
    check("play_store", (await M.User.findById(u._id))?.billingProvider === "play_store" && (await M.Payment.findOne({ orderId: "rc_GPA.1" }))?.provider === "play_store");
  });

  it("duplicate delivery (same event id) is applied once", async () => {
    const { u, uid } = await owner("dup@x.com");
    const e = ev({ app_user_id: uid, transaction_id: "tx_dup" });
    const first = await hook(e), second = await hook(e);
    check("granted then duplicate", first.body.result === "granted" && second.body.result === "duplicate", [first.body, second.body]);
    check("one Payment", (await M.Payment.countDocuments({ userId: u._id })) === 1);
  });

  it("renewal of a verified account extends access and stays active (no re-approval)", async () => {
    const { u, uid } = await owner("renew@x.com", { verifiedAt: new Date(), accountStatus: "active", subscriptionEndDate: new Date(Date.now() + 5 * DAY), subscriptionPlan: "monthly" });
    await hook(ev({ type: "RENEWAL", app_user_id: uid, expiration_at_ms: Date.now() + 35 * DAY, transaction_id: "tx_renew" }));
    const d = await M.User.findById(u._id);
    check("active and extended", d?.accountStatus === "active" && Math.round(await daysLeft(u._id)) === 35);
  });

  it("never shortens access the user already has (e.g. Razorpay time)", async () => {
    const { u, uid } = await owner("both@x.com", { verifiedAt: new Date(), accountStatus: "active", subscriptionEndDate: new Date(Date.now() + 300 * DAY), billingProvider: "razorpay" });
    await hook(ev({ app_user_id: uid, expiration_at_ms: Date.now() + 30 * DAY, transaction_id: "tx_both" }));
    check("still ~300 days", Math.round(await daysLeft(u._id)) === 300);
  });

  it("a rejected account is not resurrected by a purchase", async () => {
    const { u, uid } = await owner("rej@x.com", { accountStatus: "rejected" });
    const r = await hook(ev({ app_user_id: uid, transaction_id: "tx_rej" }));
    check("ignored", r.body.result === "ignored" && (await M.User.findById(u._id))?.accountStatus === "rejected" && (await M.Payment.countDocuments({ orderId: "rc_tx_rej" })) === 0);
  });

  it("purchasers are supported", async () => {
    const p = await mk.purchaser("pur@x.com");
    await hook(ev({ app_user_id: appUserIdFor("Purchaser", p._id), product_id: "meditrap_quarterly", transaction_id: "tx_pur" }));
    const d = await M.Purchaser.findById(p._id);
    check("applied to Purchaser", d?.subscriptionPlan === "quarterly" && d.paymentStatus === "paid" && (await M.Payment.findOne({ orderId: "rc_tx_pur" }))?.userModel === "Purchaser");
  });

  it("ignores events it cannot attribute or understand (acked, no change)", async () => {
    const rs = await Promise.all([
      hook(ev({ app_user_id: "$RCAnonymousID:abc" })),
      hook(ev({ app_user_id: "user:64b000000000000000000009" })),
      hook(ev({ app_user_id: appUserIdFor("User", "64b000000000000000000009"), store: "STRIPE" })),
      hook(ev({ type: "BILLING_ISSUE", app_user_id: appUserIdFor("User", "64b000000000000000000009") })),
      hook(ev({ app_user_id: appUserIdFor("User", "64b000000000000000000009"), product_id: "some_other_product" })),
    ]);
    check("all 200", rs.every((r) => r.status === 200), rs.map((r) => r.body));
  });

  it("finds the account through aliases when app_user_id is anonymous", async () => {
    const { u, uid } = await owner("alias@x.com");
    await hook(ev({ app_user_id: "$RCAnonymousID:zzz", aliases: ["$RCAnonymousID:zzz", uid], transaction_id: "tx_alias" }));
    check("granted", (await M.User.findById(u._id))?.paymentStatus === "paid");
  });
});

describe("cancellation, expiry, refunds", () => {
  it("cancellation turns auto-renew off but keeps access to the paid-through date", async () => {
    const { u, uid } = await owner("cancel@x.com");
    await hook(ev({ app_user_id: uid, transaction_id: "tx_c" }));
    await hook(ev({ type: "CANCELLATION", app_user_id: uid, cancel_reason: "UNSUBSCRIBE", event_timestamp_ms: Date.now() + 1000 }));
    const d = await M.User.findById(u._id);
    check("autoRenews false, still has time", d?.autoRenews === false && (await daysLeft(u._id)) > 25);
  });

  it("a stale (older) cancellation cannot override a newer renewal", async () => {
    const { u, uid } = await owner("stale@x.com", { verifiedAt: new Date(), accountStatus: "active" });
    const t0 = Date.now();
    await hook(ev({ type: "RENEWAL", app_user_id: uid, transaction_id: "tx_s", event_timestamp_ms: t0 + 5000 }));
    await hook(ev({ type: "CANCELLATION", app_user_id: uid, cancel_reason: "UNSUBSCRIBE", event_timestamp_ms: t0 }));
    check("autoRenews still true", (await M.User.findById(u._id))?.autoRenews === true);
  });

  it("expiration changes nothing but the flag; the date already stored ends access", async () => {
    const { u, uid } = await owner("exp@x.com");
    await hook(ev({ app_user_id: uid, transaction_id: "tx_e" }));
    const before = (await M.User.findById(u._id))!.subscriptionEndDate!.getTime();
    await hook(ev({ type: "EXPIRATION", app_user_id: uid, event_timestamp_ms: Date.now() + 1000 }));
    check("end unchanged", (await M.User.findById(u._id))?.subscriptionEndDate?.getTime() === before);
  });

  it("a store refund ends access immediately and marks the Payment refunded", async () => {
    const { u, uid } = await owner("refund@x.com", { verifiedAt: new Date(), accountStatus: "active" });
    await hook(ev({ app_user_id: uid, transaction_id: "tx_r" }));
    const t = await token(app, "refund@x.com");
    check("has access before", (await api("get", "/medicine", t)).status === 200);
    await hook(ev({ type: "CANCELLATION", app_user_id: uid, cancel_reason: "CUSTOMER_SUPPORT", transaction_id: "tx_r", event_timestamp_ms: Date.now() + 1000 }));
    check("Payment refunded", (await M.Payment.findOne({ orderId: "rc_tx_r" }))?.status === "refunded");
    const r = await api("get", "/medicine", t);
    check("gated again", r.status === 403 && r.body.code === "subscription_expired", r.body);
  });

  it("a refund of store time does not touch time that came from Razorpay", async () => {
    const { u, uid } = await owner("rz@x.com", { verifiedAt: new Date(), accountStatus: "active", subscriptionEndDate: new Date(Date.now() + 200 * DAY), billingProvider: "razorpay" });
    await hook(ev({ type: "CANCELLATION", app_user_id: uid, cancel_reason: "CUSTOMER_SUPPORT", transaction_id: "tx_none" }));
    check("unchanged", Math.round(await daysLeft(u._id)) === 200);
  });
});

describe("sync (server verifies with RevenueCat; the device is never trusted)", () => {
  const rcResponse = (subs: Record<string, object>) => ({ ok: true, json: async () => ({ subscriber: { subscriptions: subs } }) }) as unknown as Response;

  it("applies an active store subscription found at RevenueCat, using the secret key", async () => {
    const { u } = await owner("sync@x.com");
    const seen: { url: string; auth: string }[] = [];
    __setFetchForTests((async (url: string, init?: RequestInit) => {
      seen.push({ url, auth: String((init?.headers as Record<string, string>)?.Authorization) });
      return rcResponse({ meditrap_yearly: { expires_date: new Date(Date.now() + 360 * DAY).toISOString(), store: "app_store", store_transaction_id: "tx_sync", price: { amount: 1199, currency: "INR" } } });
    }) as unknown as typeof fetch);
    const t = await token(app, "sync@x.com");
    const r = await api("post", "/billing/sync", t);
    const d = await M.User.findById(u._id);
    check("active + plan", r.body.active === true && r.body.planKey === "yearly" && d?.subscriptionPlan === "yearly" && d.billingProvider === "app_store" && d.paymentStatus === "paid", r.body);
    check("asked RevenueCat for THIS user with the secret key", seen[0]!.url.includes(encodeURIComponent(appUserIdFor("User", u._id))) && seen[0]!.auth === "Bearer sk_rc_test", seen);
    check("Payment recorded once on repeat", (await api("post", "/billing/sync", t)).status === 200 && (await M.Payment.countDocuments({ orderId: "rc_tx_sync" })) === 1);
  });

  it("an expired or unknown subscription grants nothing", async () => {
    const { u } = await owner("nosub@x.com");
    __setFetchForTests((async () => rcResponse({ meditrap_monthly: { expires_date: new Date(Date.now() - DAY).toISOString(), store: "app_store" }, other: { expires_date: new Date(Date.now() + DAY).toISOString(), store: "app_store" } })) as unknown as typeof fetch);
    const r = await api("post", "/billing/sync", await token(app, "nosub@x.com"));
    check("not active, untouched", r.body.active === false && (await M.User.findById(u._id))?.paymentStatus === "unpaid");
  });

  it("RevenueCat being unreachable is a 502, not a silent grant", async () => {
    await owner("down@x.com");
    __setFetchForTests((async () => { throw new Error("network"); }) as unknown as typeof fetch);
    const r = await api("post", "/billing/sync", await token(app, "down@x.com"));
    check("502", r.status === 502 && r.body.code === "billing_unreachable", r.body);
    __setFetchForTests((async () => ({ ok: false, status: 500 })) as unknown as typeof fetch);
    check("RevenueCat 500 → 502", (await api("post", "/billing/sync", await token(app, "down@x.com"))).status === 502);
  });

  it("only pharmacies/purchasers can sync, and it needs a token", async () => {
    await mk.stockist("s@x.com");
    check("401", (await api("post", "/billing/sync")).status === 401);
    check("stockist 403", (await api("post", "/billing/sync", await token(app, "s@x.com", "stockist"))).status === 403);
  });

  it("works for an expired-trial user (not behind the subscription gate) and flows into verification", async () => {
    const { u } = await owner("trialover@x.com", mk.expiredTrial);
    __setFetchForTests((async () => rcResponse({ meditrap_monthly: { expires_date: new Date(Date.now() + 29 * DAY).toISOString(), store: "play_store", store_transaction_id: "GPA.sync" } })) as unknown as typeof fetch);
    const login = await request(app).post("/api/auth/login").send({ email: "trialover@x.com", password: "Passw0rd!x", role: "medical_owner" });
    check("blocked with tokens", login.body.code === "trial_expired" && !!login.body.accessToken);
    const r = await api("post", "/billing/sync", login.body.accessToken);
    check("synced", r.body.active === true);
    check("now awaiting admin verification", (await M.User.findById(u._id))?.accountStatus === "pending_admin_verification");
  });
});

describe("/auth/me exposes billing info for the app", () => {
  it("billingProvider and autoRenews", async () => {
    const { uid } = await owner("me@x.com");
    await hook(ev({ app_user_id: uid, transaction_id: "tx_me" }));
    const r = await api("get", "/auth/me", await token(app, "me@x.com").catch(() => ""));
    const login = await request(app).post("/api/auth/login").send({ email: "me@x.com", password: "Passw0rd!x", role: "medical_owner" });
    const me = await api("get", "/auth/me", login.body.accessToken);
    check("fields present", me.body.access.billingProvider === "app_store" && me.body.access.autoRenews === true, me.body.access);
    void r;
  });
});

describe("a failed event is not lost (idempotency lock is released on failure)", () => {
  it("transient failure → RevenueCat's retry is processed, not dropped as a duplicate", async () => {
    const { u, uid } = await owner("flaky@x.com");
    const e = ev({ app_user_id: uid, transaction_id: "tx_flaky" });
    const spy = jest.spyOn(M.Payment, "updateOne").mockRejectedValueOnce(new Error("db blip"));
    const first = await hook(e);
    spy.mockRestore();
    check("first delivery fails with a 5xx so RevenueCat retries", first.status >= 500, first.body);
    check("nothing granted yet, and no lock left behind", !(await M.User.findById(u._id))?.subscriptionEndDate && !(await M.BillingEvent.exists({ eventId: e.id })));
    const retry = await hook(e);
    check("the retry grants", retry.body.result === "granted" && !!(await M.User.findById(u._id))?.subscriptionEndDate, retry.body);
    check("and a later duplicate is still deduplicated", (await hook(e)).body.result === "duplicate");
  });

  it("a worker that died mid-way (lock, no doneAt) is taken over after the stale window; a fresh lock is not", async () => {
    const { u, uid } = await owner("crash@x.com");
    const e = ev({ app_user_id: uid, transaction_id: "tx_crash" });
    await M.BillingEvent.create({ eventId: e.id, type: e.type, lockedAt: new Date() });
    check("someone is working on it right now → duplicate", (await hook(e)).body.result === "duplicate");
    await M.BillingEvent.updateOne({ eventId: e.id }, { lockedAt: new Date(Date.now() - 5 * 60_000) });
    const taken = await hook(e);
    check("stale lock is taken over and applied", taken.body.result === "granted" && !!(await M.User.findById(u._id))?.subscriptionEndDate, taken.body);
    check("marked done", !!(await M.BillingEvent.findOne({ eventId: e.id }))?.doneAt);
  });
});

describe("refunds cannot be undone by a late event", () => {
  it("an older RENEWAL for a refunded transaction does not re-grant access", async () => {
    const { u, uid } = await owner("refunded@x.com");
    await hook(ev({ app_user_id: uid, transaction_id: "tx_ref", type: "INITIAL_PURCHASE" }));
    await hook(ev({ app_user_id: uid, transaction_id: "tx_ref", type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT" }));
    check("access ended", (await M.User.findById(u._id))!.subscriptionEndDate!.getTime() <= Date.now());
    check("payment marked refunded", (await M.Payment.findOne({ orderId: "rc_tx_ref" }))?.status === "refunded");
    const late = await hook(ev({ app_user_id: uid, transaction_id: "tx_ref", type: "RENEWAL" })); // delivered late, new event id
    check("ignored", late.body.result === "ignored", late.body);
    check("still ended", (await M.User.findById(u._id))!.subscriptionEndDate!.getTime() <= Date.now());
  });
});
