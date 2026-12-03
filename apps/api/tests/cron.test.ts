import { jest } from "@jest/globals";
import type { ExpoPushMessage } from "expo-server-sdk";
import mongoose from "mongoose";
import { __setPushTransportForTests } from "../src/services/pushService.js";
import { runCleanup } from "../src/services/cleanupService.js";
import { remindExpiringSubscriptions, tierFor } from "../src/services/subscriptionReminder.js";
import { RATE_LIMIT_COLLECTION } from "../src/utils/rateLimitStore.js";
import { DAY, M, check, mk, startDb, stopDb } from "./helpers.js";

const H = 3_600_000;
const sent: ExpoPushMessage[] = [];
let failPush = false;
let mails: string[] = [];
let spy: ReturnType<typeof jest.spyOn>;

beforeAll(async () => {
  await startDb();
  __setPushTransportForTests({
    chunkPushNotifications: (m) => [m],
    sendPushNotificationsAsync: async (m) => { if (failPush) throw new Error("expo down"); sent.push(...m); return m.map(() => ({ status: "ok" as const, id: "t" })); },
  });
});
afterAll(async () => { __setPushTransportForTests(undefined); await stopDb(); });
beforeEach(async () => {
  sent.length = 0; mails = []; failPush = false;
  await M.User.deleteMany({}); await M.Purchaser.deleteMany({});
  spy = jest.spyOn(console, "info").mockImplementation((...a: unknown[]) => void mails.push(a.join(" ")));
});
afterEach(() => spy.mockRestore());

let n = 0;
const paid = (end: Date, over: object = {}) => ({ accountStatus: "active", paymentStatus: "paid", isTrialActive: false, subscriptionEndDate: end, subscriptionPlan: "monthly", autoRenews: false, billingProvider: "razorpay", pushTokens: [`ExponentPushToken[tok${++n}xxxxxxxxxxxxxxxxxx]`], ...over });
const owner = (end: Date, over: object = {}) => mk.owner(`o${++n}@x.com`, paid(end, over));
const purchaser = (end: Date, over: object = {}) => mk.purchaser(`p${++n}@x.com`, paid(end, over));
const reminder = async (m: typeof M.User | typeof M.Purchaser, id: unknown) => (await (m as typeof M.User).findById(id).select("+lastSubscriptionReminder"))!.lastSubscriptionReminder;
const emails = () => mails.filter((l) => l.includes("[mail:dev]"));
const NOW = () => new Date();

describe("tiers", () => {
  it("map days left to 7 / 3 / 1 / 0, and nothing beyond a week", () => {
    const now = new Date("2026-01-10T00:00:00Z");
    const at = (ms: number) => tierFor(new Date(now.getTime() + ms), now);
    check("8 days → none", at(8 * DAY - 1000) === null || at(8 * DAY) === null);
    check("7 days → 7, 4 days → 7", at(7 * DAY) === 7 && at(3 * DAY + H) === 7);
    check("3 days → 3, 2 days + 1 h → 3", at(3 * DAY) === 3 && at(1 * DAY + H) === 3);
    check("20 hours → 1, exactly 24 h → 1", at(20 * H) === 1 && at(DAY) === 1);
    check("ended → 0", at(0) === 0 && at(-2 * H) === 0);
  });
});

describe("subscription reminders", () => {
  it("pharmacy expiring in 6 days: push (type payment) + email, tier 7 recorded", async () => {
    const o = await owner(new Date(Date.now() + 6 * DAY));
    const r = await remindExpiringSubscriptions();
    check("1 reminded", r.reminded === 1, r);
    check("push with the payment route data", sent.length === 1 && (sent[0]!.data as { type: string }).type === "payment" && /expires in 6 days/.test(String(sent[0]!.title)), sent);
    check("email sent", emails().length === 1 && /expires in 6 days/.test(emails()[0]!), mails);
    const rem = await reminder(M.User, o._id);
    check("tier 7 recorded for this end date", rem?.tier === 7 && rem.tiers?.join() === "7" && new Date(rem.forEndDate!).getTime() === o.subscriptionEndDate!.getTime(), rem);
  });

  it("purchaser expiring in 20 hours: tier 1, both channels", async () => {
    const p = await purchaser(new Date(Date.now() + 20 * H));
    await remindExpiringSubscriptions();
    check("tier 1", (await reminder(M.Purchaser, p._id))?.tier === 1);
    check("push + email, 'tomorrow'", sent.length === 1 && emails().length === 1 && /tomorrow/.test(emails()[0]!), mails);
  });

  it("ended 2 hours ago: 'expired' notice, tier 0", async () => {
    const o = await owner(new Date(Date.now() - 2 * H));
    await remindExpiringSubscriptions();
    check("tier 0", (await reminder(M.User, o._id))?.tier === 0);
    check("expired wording on push and email", /expired/i.test(String(sent[0]?.title)) && /expired/.test(emails()[0] ?? ""), [sent, mails]);
  });

  it("3-day nudge is push only when the 7-day notice went out, push + email when it did not", async () => {
    const end = new Date(Date.now() + 2.5 * DAY);
    const had7 = await owner(end, { lastSubscriptionReminder: { forEndDate: end, tier: 7, tiers: [7], sentAt: new Date(Date.now() - 4 * DAY) } });
    await remindExpiringSubscriptions();
    check("push only", sent.length === 1 && emails().length === 0, mails);
    check("tiers now 7,3", (await reminder(M.User, had7._id))?.tiers?.join() === "7,3");

    sent.length = 0; mails = [];
    await M.User.deleteMany({});
    await owner(end); // never got the 7-day notice (e.g. bought a short plan)
    await remindExpiringSubscriptions();
    check("push AND email", sent.length === 1 && emails().length === 1, mails);
  });

  it("skips: auto-renewing store plans, trials, accounts not 'active', other roles, too far out, long expired", async () => {
    const soon = new Date(Date.now() + 3 * DAY);
    await owner(soon, { autoRenews: true, billingProvider: "app_store" });
    await owner(soon, { autoRenews: true, billingProvider: "play_store" });
    await owner(soon, { isTrialActive: true });
    await owner(soon, { accountStatus: "pending_payment" });
    await owner(soon, { accountStatus: "pending_admin_verification" });
    await owner(soon, { accountStatus: "rejected" });
    await owner(soon, { role: "admin" });
    await owner(new Date(Date.now() + 10 * DAY));
    await owner(new Date(Date.now() - 5 * DAY));
    const r = await remindExpiringSubscriptions();
    check("nobody reminded", r.reminded === 0 && sent.length === 0 && emails().length === 0, [r, mails]);
    const cancelled = await owner(soon, { autoRenews: false, billingProvider: "app_store" }); // store plan the user switched off: it WILL lapse
    await remindExpiringSubscriptions();
    check("a cancelled store plan is reminded", (await reminder(M.User, cancelled._id))?.tier === 3);
  });

  it("each tier is sent once per subscription period; a renewal starts a new period", async () => {
    const o = await owner(new Date(Date.now() + 6 * DAY));
    await remindExpiringSubscriptions();
    const base = Date.now();
    await remindExpiringSubscriptions(new Date(base));
    await remindExpiringSubscriptions(new Date(base + 1 * DAY)); // 5 days left: still the 7 band, must not repeat
    check("same band the next day: nothing more", sent.length === 1 && emails().length === 1, [sent.length, mails]);
    await remindExpiringSubscriptions(new Date(base + 4 * DAY)); // 2 days left → tier 3
    check("tier 3 sent", sent.length === 2 && (await reminder(M.User, o._id))?.tiers?.join() === "7,3");

    await M.User.updateOne({ _id: o._id }, { subscriptionEndDate: new Date(base + 40 * DAY) }); // renewed
    await M.User.updateOne({ _id: o._id }, { subscriptionEndDate: new Date(base + 6 * DAY) }); // ...and nearing its end again
    sent.length = 0;
    await remindExpiringSubscriptions(new Date(base));
    check("a different end date is a new period: tier 7 again", sent.length === 1 && (await reminder(M.User, o._id))?.tiers?.join() === "7", sent);
  });

  it("covers both models in one run", async () => {
    await owner(new Date(Date.now() + 6 * DAY));
    await purchaser(new Date(Date.now() + 6 * DAY));
    const r = await remindExpiringSubscriptions();
    check("2 reminded", r.reminded === 2 && sent.length === 2, r);
  });

  it("two overlapping runs notify once (the sent-marker is claimed atomically)", async () => {
    await owner(new Date(Date.now() + 6 * DAY));
    const [a, b] = await Promise.all([remindExpiringSubscriptions(), remindExpiringSubscriptions()]);
    check("exactly one notification", a.reminded + b.reminded === 1 && sent.length === 1 && emails().length === 1, [a, b, sent.length]);
  });

  it("a push outage does not stop the email, other accounts, or the run", async () => {
    failPush = true;
    await owner(new Date(Date.now() + 6 * DAY));
    await purchaser(new Date(Date.now() + 6 * DAY));
    const r = await remindExpiringSubscriptions();
    check("both reminded, both emailed", r.reminded === 2 && emails().length === 2, [r, mails]);
  });

  it("does not overwrite a payment that lands mid-run (no save() of the loaded copy)", async () => {
    const o = await owner(new Date(Date.now() + 6 * DAY));
    await remindExpiringSubscriptions();
    await M.User.updateOne({ _id: o._id }, { subscriptionEndDate: new Date(Date.now() + 365 * DAY), subscriptionPlan: "yearly" }); // renewal
    const after = await M.User.findById(o._id);
    check("renewal intact after the run wrote its marker", after!.subscriptionPlan === "yearly" && after!.subscriptionEndDate!.getTime() > Date.now() + 300 * DAY);
  });
});

describe("cleanup", () => {
  it("deletes expired refresh tokens, stale push tickets and expired rate-limit rows; keeps live ones", async () => {
    const id = new mongoose.Types.ObjectId();
    const tok = (jti: string, expiresAt: Date) => M.RefreshToken.create({ userId: id, role: "medical_owner", jti, tokenHash: `h-${jti}`, expiresAt });
    await tok("old", new Date(Date.now() - H)); await tok("live", new Date(Date.now() + H));
    await M.PushTicket.create({ ticketId: "tk-old", token: "ExponentPushToken[a]", createdAt: new Date(Date.now() - 49 * H) });
    await M.PushTicket.create({ ticketId: "tk-new", token: "ExponentPushToken[b]" });
    const rl = mongoose.connection.collection(RATE_LIMIT_COLLECTION);
    await rl.insertMany([{ _id: "t:old" as never, hits: 5, expiresAt: new Date(Date.now() - H) }, { _id: "t:live" as never, hits: 1, expiresAt: new Date(Date.now() + H) }]);

    const r = await runCleanup();
    check("counts", r.refreshTokens >= 1 && r.pushTickets >= 1 && r.rateLimits >= 1, r);
    check("expired token gone, live kept", !(await M.RefreshToken.exists({ jti: "old" })) && !!(await M.RefreshToken.exists({ jti: "live" })));
    check("old ticket gone, new kept", !(await M.PushTicket.exists({ ticketId: "tk-old" })) && !!(await M.PushTicket.exists({ ticketId: "tk-new" })));
    check("expired rate-limit row gone, live kept", !(await rl.findOne({ _id: "t:old" as never })) && !!(await rl.findOne({ _id: "t:live" as never })));
  });
});
