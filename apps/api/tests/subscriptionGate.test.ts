import { M, check, mk, startDb, stopDb } from "./helpers.js";
import { checkSubscription } from "../src/services/accountService.js";

beforeAll(startDb);
afterAll(stopDb);
const DAY = 86_400_000;
const past = (d: number) => new Date(Date.now() - d * DAY);
const future = (d: number) => new Date(Date.now() + d * DAY);
const status = async (email: string) => (await M.User.findOne({ email }))!;

describe("subscription gate is race-safe", () => {
  it("a payment that lands between our read and our write is NOT overwritten by the expiry flip", async () => {
    const u = await mk.owner("race@x.com", { accountStatus: "active", subscriptionEndDate: past(1), verifiedAt: new Date(), paymentStatus: "paid" });
    const stale = (await M.User.findById(u._id))!; // what a concurrent request loaded: expired subscription
    // ...the renewal webhook lands now:
    await M.User.updateOne({ _id: u._id }, { subscriptionEndDate: future(30), accountStatus: "active", paymentRequired: false });
    const denial = await checkSubscription("medical_owner", stale);
    const after = await status("race@x.com");
    check("request is let through (the account is paid up)", denial === null, denial);
    check("the renewal survived", after.accountStatus === "active" && after.subscriptionEndDate!.getTime() > Date.now() && after.paymentRequired === false, after);
  });

  it("an expired subscription still flips to pending_payment (atomically) and is denied", async () => {
    const u = await mk.owner("expired@x.com", { accountStatus: "active", subscriptionEndDate: past(2), paymentStatus: "paid" });
    const denial = await checkSubscription("medical_owner", (await M.User.findById(u._id))!);
    check("subscription_expired", denial?.code === "subscription_expired", denial);
    const after = await status("expired@x.com");
    check("persisted", after.accountStatus === "pending_payment" && after.paymentRequired === true && after.isTrialActive === false);
    check("a second, concurrent request sees payment_required", (await checkSubscription("medical_owner", (await M.User.findById(u._id))!))?.code === "payment_required");
  });

  it("trial end flips once; concurrent callers cannot corrupt it", async () => {
    const u = await mk.owner("trial@x.com", mk.expiredTrial);
    const docs = await Promise.all([1, 2, 3].map(() => M.User.findById(u._id)));
    const out = await Promise.all(docs.map((d) => checkSubscription("medical_owner", d!)));
    check("all three denied", out.every((d) => d !== null), out.map((d) => d?.code));
    check("exactly one stored state", (await status("trial@x.com")).accountStatus === "pending_payment");
  });

  it("repairs the stuck state: pending_payment WITH a future end date (a past lost race)", async () => {
    const verified = await mk.owner("stuck1@x.com", { accountStatus: "pending_payment", paymentRequired: true, subscriptionEndDate: future(20), verifiedAt: new Date(), paymentStatus: "paid" });
    check("verified account gets in", (await checkSubscription("medical_owner", (await M.User.findById(verified._id))!)) === null);
    const a = await status("stuck1@x.com");
    check("repaired to active", a.accountStatus === "active" && a.paymentRequired === false, a);

    const unverified = await mk.owner("stuck2@x.com", { accountStatus: "pending_payment", paymentRequired: true, subscriptionEndDate: future(20), paymentStatus: "paid" });
    const denial = await checkSubscription("medical_owner", (await M.User.findById(unverified._id))!);
    check("never-verified account goes to admin verification, as a normal first payment would", denial?.code === "pending_admin_verification", denial);
    check("persisted", (await status("stuck2@x.com")).accountStatus === "pending_admin_verification");
  });

  it("does not 'repair' a genuinely unpaid account", async () => {
    const u = await mk.owner("unpaid@x.com", { accountStatus: "pending_payment", paymentRequired: true, subscriptionEndDate: past(5), paymentStatus: "unpaid" });
    check("still payment_required", (await checkSubscription("medical_owner", (await M.User.findById(u._id))!))?.code === "payment_required");
    check("unchanged", (await status("unpaid@x.com")).accountStatus === "pending_payment");
  });
});
