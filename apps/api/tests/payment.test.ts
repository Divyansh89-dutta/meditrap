import { createHmac } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { __setRazorpayForTests } from "../src/config/razorpay.js";
import { DAY, M, check, client, loadApp, login, mk, startDb, stopDb, token } from "./helpers.js";

const KEY_SECRET = "rzp_secret_test", WH_SECRET = "wh_secret_test";
let app: Express, api: ReturnType<typeof client>, TA: string;
let razorpayCalls = 0, seq = 0;

beforeAll(async () => {
  await startDb();
  __setRazorpayForTests({ orders: { create: async (o: object) => { razorpayCalls++; return { id: `order_${++seq}`, ...o }; } } });
  app = await loadApp();
  api = client(app);
  await mk.admin("admin@x.com");
  TA = await token(app, "admin@x.com", "admin");
});
afterAll(stopDb);

const sign = (o: string, p: string) => createHmac("sha256", KEY_SECRET).update(`${o}|${p}`).digest("hex");
const hook = (body: object, secret = WH_SECRET, sig?: string) => {
  const raw = JSON.stringify(body);
  return request(app).post("/api/payment/webhook").set("Content-Type", "application/json")
    .set("x-razorpay-signature", sig ?? createHmac("sha256", secret).update(raw).digest("hex")).send(raw);
};
const captured = (orderId: string, paymentId: string, amount: number) => ({ event: "payment.captured", payload: { payment: { entity: { id: paymentId, order_id: orderId, amount, currency: "INR" } } } });
const daysLeft = async (email: string) => Math.round(((await M.User.findOne({ email }))?.subscriptionEndDate?.getTime() ?? 0) - Date.now()) / DAY;
const days = async (email: string) => Math.round(await daysLeft(email));
const verify = (tk: string, order: string, pay: string, sig = sign(order, pay)) =>
  api("post", "/payment/verify", tk, { razorpay_order_id: order, razorpay_payment_id: pay, razorpay_signature: sig });
const order = async (tk: string, planKey = "monthly") => (await api("post", "/payment/create-order", tk, { planKey })).body.orderId as string;

describe("create-order", () => {
  it("is authenticated and limited to pharmacies/purchasers", async () => {
    await mk.stockist("s@x.com");
    check("401", (await api("post", "/payment/create-order")).status === 401);
    check("stockist 403", (await api("post", "/payment/create-order", await token(app, "s@x.com", "stockist"), { planKey: "monthly" })).status === 403);
    check("admin 403", (await api("post", "/payment/create-order", TA, { planKey: "monthly" })).status === 403);
  });

  it("amount is decided by the server; a Payment record is created", async () => {
    const u = await mk.owner("u1@x.com");
    const T = await token(app, "u1@x.com");
    check("bad plan 400", (await api("post", "/payment/create-order", T, { planKey: "free" })).status === 400);
    const r = await api("post", "/payment/create-order", T, { planKey: "monthly", amount: 1 });
    check("server amount (client's ignored)", r.status === 200 && r.body.amount === 30_000 && r.body.currency === "INR" && r.body.keyId === "rzp_test_key", r.body);
    const p = await M.Payment.findOne({ orderId: r.body.orderId });
    check("Payment doc", p?.status === "created" && String(p.userId) === String(u._id) && p.userModel === "User" && p.planKey === "monthly" && p.amount === 30_000);
  });

  it("double-tap reuses the open order; a different plan gets a new one", async () => {
    const T = await token(app, "u1@x.com");
    const before = razorpayCalls;
    const a = await order(T), b = await order(T);
    check("same order, no extra Razorpay call", a === b && razorpayCalls === before);
    check("new plan, new order", (await order(T, "yearly")) !== a);
  });

  it("lists plans", async () => {
    const r = await api("get", "/payment/plans", await token(app, "u1@x.com"));
    check("3 plans with the agreed prices", r.body.data.map((p: { amount: number }) => p.amount).join() === "30000,60000,120000");
  });
});

describe("verify (client path)", () => {
  let T: string, o: string;
  beforeAll(async () => {
    T = await token(app, "u1@x.com");
    o = await order(T);
  });

  it("rejects bad input and bad signatures, granting nothing", async () => {
    check("missing fields 400", (await api("post", "/payment/verify", T, { razorpay_order_id: o })).status === 400);
    check("non-hex signature 400", (await verify(T, o, "pay_A", "zz")).status === 400);
    const r = await verify(T, o, "pay_A", "a".repeat(64));
    check("wrong signature", r.status === 400 && r.body.code === "signature_invalid");
    check("signature for another payment id", (await verify(T, o, "pay_OTHER", sign(o, "pay_A"))).status === 400);
    check("nothing granted", (await M.User.findOne({ email: "u1@x.com" }))?.subscriptionEndDate === null && (await M.Payment.findOne({ orderId: o }))?.status === "created");
  });

  it("cross-user verify is refused (old bug: anyone could claim someone else's payment)", async () => {
    await mk.owner("u2@x.com");
    const T2 = await token(app, "u2@x.com");
    const r = await verify(T2, o, "pay_A"); // perfectly signed, but not u2's order
    check("404, indistinguishable from an unknown order", r.status === 404 && (await verify(T2, "order_nope", "pay_A")).status === 404);
    check("u2 got nothing", (await M.User.findOne({ email: "u2@x.com" }))?.subscriptionEndDate === null);
  });

  it("valid verify grants +30d, waits for admin; repeat is idempotent; webhook doesn't double-apply", async () => {
    const r = await verify(T, o, "pay_A");
    const u = await M.User.findOne({ email: "u1@x.com" });
    check("applied", r.status === 200 && r.body.alreadyProcessed === false && u?.accountStatus === "pending_admin_verification" && u.paymentStatus === "paid" && u.subscriptionPlan === "monthly" && u.planAmount === 30_000 && !u.isTrialActive && !u.pendingPlanKey && u.razorpayPaymentId === "pay_A", u);
    check("≈30 days", (await days("u1@x.com")) === 30);
    const end = u!.subscriptionEndDate!.getTime();
    const again = await verify(T, o, "pay_A");
    check("idempotent", again.status === 200 && again.body.alreadyProcessed === true && (await M.User.findOne({ email: "u1@x.com" }))?.subscriptionEndDate?.getTime() === end);
    check("webhook afterwards confirms only", (await hook(captured(o, "pay_A", 30_000))).status === 200 && (await M.User.findOne({ email: "u1@x.com" }))?.subscriptionEndDate?.getTime() === end && (await M.Payment.findOne({ orderId: o }))?.webhookVerified === true);
  });

  it("full lifecycle: blocked until admin approves, then business routes open", async () => {
    check("gated while pending verification", (await api("get", "/medicine", T)).body.code === "pending_admin_verification");
    check("can't pay again while waiting", (await api("post", "/payment/create-order", T, { planKey: "monthly" })).status === 409);
    const id = (await M.User.findOne({ email: "u1@x.com" }))!._id;
    check("admin approves", (await api("patch", `/admin/users/${id}/approve`, TA)).body.data.accountStatus === "active");
    check("open", (await api("get", "/medicine", T)).status === 200);
    const h = await api("get", "/payment/history", T);
    check("history shows captured", h.body.data.some((p: { status: string }) => p.status === "captured"));
  });
});

describe("webhook", () => {
  it("rejects missing, forged and tampered signatures", async () => {
    check("none", (await request(app).post("/api/payment/webhook").set("Content-Type", "application/json").send("{}")).status === 400);
    check("wrong secret", (await hook(captured("order_x", "pay_x", 1), "wrong")).status === 400);
    check("signature of a different body", (await hook(captured("order_x", "pay_x", 1), WH_SECRET, createHmac("sha256", WH_SECRET).update("other").digest("hex"))).status === 400);
    check("fails closed if mounted behind JSON/auth: route exists only via raw router", (await request(app).post("/api/payment/webhook").send({ a: 1 })).status === 400);
  });

  it("is the source of truth: amount mismatch ignored, unknown orders acknowledged", async () => {
    await mk.owner("u3@x.com");
    const T = await token(app, "u3@x.com");
    const o = await order(T, "quarterly");
    check("amount mismatch ignored", (await hook(captured(o, "pay_B", 100))).status === 200 && (await M.Payment.findOne({ orderId: o }))?.status === "created");
    check("foreign order acknowledged", (await hook(captured("order_foreign", "pay_F", 500))).status === 200);
    check("unrelated event acknowledged", (await hook({ event: "settlement.processed" })).status === 200);

    check("failed marks created→failed", (await hook({ event: "payment.failed", payload: { payment: { entity: { id: "pay_C", order_id: o, error_description: "declined" } } } })).status === 200 && (await M.Payment.findOne({ orderId: o }))?.status === "failed");
    check("a retry on the same order can still succeed", (await hook(captured(o, "pay_D", 60_000))).status === 200 && (await M.Payment.findOne({ orderId: o }))?.status === "captured" && (await days("u3@x.com")) === 90);
    check("late failure cannot downgrade captured", (await hook({ event: "payment.failed", payload: { payment: { entity: { id: "pay_E", order_id: o } } } })).status === 200 && (await M.Payment.findOne({ orderId: o }))?.status === "captured");
    check("granted without the client ever calling verify", (await M.User.findOne({ email: "u3@x.com" }))?.accountStatus === "pending_admin_verification");
  });

  it("order.paid works too", async () => {
    const u = await mk.owner("u4@x.com");
    const o = await order(await token(app, "u4@x.com"), "yearly");
    check("365d", (await hook({ event: "order.paid", payload: { order: { entity: { id: o } }, payment: { entity: { id: "pay_O", order_id: o, amount: 120_000, currency: "INR" } } } })).status === 200 && (await days("u4@x.com")) === 365 && !!u);
  });

  it("race: client verify + duplicate webhooks at once grant exactly once", async () => {
    await mk.owner("u5@x.com");
    const T = await token(app, "u5@x.com");
    const o = await order(T);
    await Promise.all([verify(T, o, "pay_R"), hook(captured(o, "pay_R", 30_000)), hook(captured(o, "pay_R", 30_000)), verify(T, o, "pay_R")]);
    check("30 days, not 60/90/120", (await days("u5@x.com")) === 30 && (await M.Payment.countDocuments({ orderId: o, status: "captured" })) === 1);
  });

  it("full refund ends access and is recorded", async () => {
    const before = await M.Payment.findOne({ paymentId: "pay_R" });
    check("precondition", before?.status === "captured");
    check("refund ack", (await hook({ event: "refund.processed", payload: { refund: { entity: { payment_id: "pay_R", amount: 30_000 } } } })).status === 200);
    check("refunded", (await M.Payment.findOne({ paymentId: "pay_R" }))?.status === "refunded");
    const l = await login(app, "u5@x.com");
    check("gated again", l.success === false && ["subscription_expired", "pending_admin_verification"].includes(l.code), l);
    check("refund for an unknown payment is harmless", (await hook({ event: "refund.processed", payload: { refund: { entity: { payment_id: "pay_nope", amount: 1 } } } })).status === 200);
  });
});

describe("renewals and expired trials", () => {
  it("renewal with paymentStatus already 'paid' applies and stacks on the remaining time (old bug: paid but got nothing)", async () => {
    await mk.owner("u6@x.com", { accountStatus: "active", paymentStatus: "paid", verifiedAt: new Date(), subscriptionPlan: "monthly", subscriptionEndDate: new Date(Date.now() + 10 * DAY) });
    const T = await token(app, "u6@x.com");
    const o = await order(T, "yearly");
    const r = await verify(T, o, "pay_RN");
    check("applied", r.status === 200 && (await days("u6@x.com")) === 375 && (await M.User.findOne({ email: "u6@x.com" }))?.subscriptionPlan === "yearly");
    check("verified account stays active (no re-approval wall)", (await M.User.findOne({ email: "u6@x.com" }))?.accountStatus === "active" && (await api("get", "/medicine", T)).status === 200);
  });

  it("expired trial: login's tokens are enough to pay, then admin activates", async () => {
    await mk.owner("u7@x.com", mk.expiredTrial);
    const l = await login(app, "u7@x.com");
    check("blocked but tokens returned", l.code === "trial_expired" && !!l.accessToken);
    const o = await order(l.accessToken, "quarterly");
    check("pays", !!o && (await verify(l.accessToken, o, "pay_7")).status === 200);
    check("waits for admin", (await login(app, "u7@x.com")).code === "pending_admin_verification");
    await api("patch", `/admin/users/${(await M.User.findOne({ email: "u7@x.com" }))!._id}/approve`, TA);
    check("active, ~90d", (await login(app, "u7@x.com")).success === true && (await days("u7@x.com")) === 90);
  });

  it("purchasers pay through the same flow (applied to the Purchaser document)", async () => {
    const p = await mk.purchaser("pur@x.com");
    const T = await token(app, "pur@x.com", "purchaser");
    const o = await order(T);
    await verify(T, o, "pay_P");
    check("Purchaser updated", (await M.Payment.findOne({ orderId: o }))?.userModel === "Purchaser" && (await M.Purchaser.findById(p._id))?.accountStatus === "pending_admin_verification");
  });

  it("audit trail and no secrets stored", async () => {
    // Events are fire-and-forget (poll, no fixed sleep). Where client-verify and webhook race, the winner logs the event, so count either kind.
    const logged = async () => (await M.EventLog.countDocuments({ event: "payment_initiated" })) >= 6 && (await M.EventLog.countDocuments({ event: { $in: ["payment_verified_webhook", "payment_verified_signature"] } })) >= 3;
    for (let i = 0; i < 40 && !(await logged()); i++) await new Promise((r) => setTimeout(r, 100));
    check("events logged", await logged());
    check("every captured payment has verifiedAt", (await M.Payment.countDocuments({ status: "captured", verifiedAt: null })) === 0);
    check("key secret never persisted", !JSON.stringify(await M.Payment.find().lean()).includes(KEY_SECRET));
  });
});

describe("Razorpay is optional", () => {
  it("without its keys, direct payments answer 503/404 instead of crashing", async () => {
    const { env } = await import("../src/config/env.js");
    const keep = { id: env.RAZORPAY_KEY_ID, secret: env.RAZORPAY_KEY_SECRET, wh: env.RAZORPAY_WEBHOOK_SECRET };
    Object.assign(env, { RAZORPAY_KEY_ID: undefined, RAZORPAY_KEY_SECRET: undefined, RAZORPAY_WEBHOOK_SECRET: undefined });
    try {
      await mk.owner("pay1@x.com");
      const app2 = await loadApp();
      const T2 = await token(app2, "pay1@x.com");
      const order = await client(app2)("post", "/payment/create-order", T2, { planKey: "monthly" });
      check("create-order → 503 payments_disabled", order.status === 503 && order.body.code === "payments_disabled", order.body);
      const wh = await request(app2).post("/api/payment/webhook").set("content-type", "application/json").send("{}");
      check("webhook → 404", wh.status === 404, wh.body);
    } finally {
      Object.assign(env, { RAZORPAY_KEY_ID: keep.id, RAZORPAY_KEY_SECRET: keep.secret, RAZORPAY_WEBHOOK_SECRET: keep.wh });
    }
  });
});
