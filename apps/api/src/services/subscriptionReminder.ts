import type { Model } from "mongoose";
import { Purchaser } from "../models/Purchaser.js";
import { User } from "../models/User.js";
import type { Role } from "../models/roles.js";
import { sendMail } from "./mailer.js";
import { sendToUser } from "./pushService.js";

/**
 * Subscription-expiry reminders for pharmacies (User, role medical_owner) and purchasers. Run once a day (cron).
 *
 * Who is reminded: paid, active accounts whose subscription ends within 7 days, or ended in the last 3 days and have
 * not been flipped to "pending payment" yet. Never: trial accounts, accounts in any other status, and store plans that
 * auto-renew (Apple/Google renew those; nagging would be wrong).
 *
 * Tiers, by days left (rounded up): 7 (4-7 days), 3 (2-3), 1 (<= 1), 0 (ended). Each tier is sent ONCE per subscription
 * period (a renewal changes the end date and starts over), so a daily run does not repeat "expires in 7 days" four
 * times. 7, 1 and 0 go by push + email; 3 is push only, unless the 7 was never sent (then it also emails).
 *
 * The "sent" marker is claimed with one conditional update BEFORE sending, so two overlapping runs (or a retry) cannot
 * both notify, and a payment webhook writing the same document is never overwritten (no save()).
 */
const DAY = 86_400_000;
const LOOKBACK_DAYS = 3; // an ended subscription is still worth one "expired" notice for a few days

export type Tier = 7 | 3 | 1 | 0;
export const tierFor = (end: Date, now: Date): Tier | null => {
  if (end.getTime() <= now.getTime()) return 0;
  const days = Math.ceil((end.getTime() - now.getTime()) / DAY);
  return days <= 1 ? 1 : days <= 3 ? 3 : days <= 7 ? 7 : null;
};

interface Source { model: Model<never>; role: Role; filter: object; nameField: "ownerName" | "fullName" }
const SOURCES: Source[] = [
  { model: User as unknown as Model<never>, role: "medical_owner", filter: { role: "medical_owner" }, nameField: "ownerName" },
  { model: Purchaser as unknown as Model<never>, role: "purchaser", filter: {}, nameField: "fullName" },
];

interface Row {
  _id: unknown; email: string; ownerName?: string; fullName?: string; subscriptionPlan?: string | null; subscriptionEndDate: Date;
  lastSubscriptionReminder?: { forEndDate?: Date; tiers?: number[] };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const dateOf = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const PLAN = { monthly: "1-month", quarterly: "3-month", yearly: "12-month" } as const;

export function messageFor(tier: Tier, name: string, end: Date, plan: string | null | undefined, daysLeft: number): { push: [string, string]; subject: string; text: string } {
  const when = dateOf(end);
  const planWord = plan && plan in PLAN ? `${PLAN[plan as keyof typeof PLAN]} ` : "";
  const keep = "Renew in the app to keep access to demands, urgent requests and supplier chat.";
  if (tier === 0)
    return { push: ["Your subscription has expired", "Renew to continue using Meditrap."], subject: "Your Meditrap subscription has expired", text: `Hi ${name}, your ${planWord}subscription expired on ${when}. Renew in the app to restore access.` };
  if (tier === 1)
    return { push: ["Your subscription expires tomorrow", "Open Meditrap and renew now."], subject: "Your Meditrap subscription expires tomorrow", text: `Hi ${name}, your ${planWord}subscription expires tomorrow (${when}). Open Meditrap and renew now.` };
  const n = Math.max(2, daysLeft);
  return {
    push: [`Your subscription expires in ${n} days`, "Renew now to avoid interruption."],
    subject: `Your Meditrap subscription expires in ${n} days`,
    text: `Hi ${name}, your ${planWord}subscription expires on ${when}. ${keep}`,
  };
}

/** Atomically records that `tier` is being sent for this period. True = this caller owns the send. */
async function claim(model: Model<never>, id: unknown, end: Date, tier: Tier, now: Date): Promise<boolean> {
  const r = await (model as unknown as Model<object>).updateOne(
    { _id: id, $or: [{ "lastSubscriptionReminder.forEndDate": { $ne: end } }, { "lastSubscriptionReminder.tiers": { $ne: tier } }] },
    [{ $set: { lastSubscriptionReminder: {
      forEndDate: end, tier, sentAt: now,
      tiers: { $concatArrays: [{ $cond: [{ $eq: ["$lastSubscriptionReminder.forEndDate", end] }, { $ifNull: ["$lastSubscriptionReminder.tiers", []] }, []] }, [tier] ] },
    } } }],
  );
  return r.modifiedCount > 0;
}

export async function remindExpiringSubscriptions(now = new Date()): Promise<{ reminded: number; skipped: number }> {
  let reminded = 0, skipped = 0;
  for (const s of SOURCES) {
    const cursor = (s.model as unknown as Model<object>)
      .find({
        ...s.filter,
        accountStatus: "active",
        isTrialActive: { $ne: true },
        subscriptionEndDate: { $gte: new Date(now.getTime() - LOOKBACK_DAYS * DAY), $lte: new Date(now.getTime() + 7 * DAY) },
        $nor: [{ autoRenews: true, billingProvider: { $in: ["app_store", "play_store"] } }], // the store renews these
      })
      .select(`email ${s.nameField} subscriptionPlan subscriptionEndDate pushTokens +lastSubscriptionReminder`)
      .lean()
      .cursor();

    for await (const raw of cursor) {
      const a = raw as unknown as Row;
      const end = new Date(a.subscriptionEndDate);
      const tier = tierFor(end, now);
      if (tier === null) { skipped++; continue; }
      try {
        const prior = a.lastSubscriptionReminder?.forEndDate && new Date(a.lastSubscriptionReminder.forEndDate).getTime() === end.getTime() ? a.lastSubscriptionReminder.tiers ?? [] : [];
        if (prior.includes(tier) || !(await claim(s.model, a._id, end, tier, now))) { skipped++; continue; }

        const name = (a[s.nameField] ?? "there").trim() || "there";
        const m = messageFor(tier, name, end, a.subscriptionPlan, Math.ceil((end.getTime() - now.getTime()) / DAY));
        const email = tier !== 3 || !prior.includes(7); // the 3-day nudge is push-only unless the 7-day notice never went out
        await Promise.all([
          sendToUser(a._id, s.role, m.push[0], m.push[1], { type: "payment" }), // best effort: never throws
          email ? sendMail(a.email, m.subject, m.text, `<p>${esc(m.text)}</p>`).catch((e: unknown) => console.error("[reminder] email failed:", e instanceof Error ? e.message : e)) : undefined,
        ]);
        reminded++;
      } catch (e) {
        console.error("[reminder] failed for one account:", e instanceof Error ? e.message : e);
        skipped++;
      }
    }
  }
  console.log(`[reminder] done: ${reminded} reminded, ${skipped} skipped`);
  return { reminded, skipped };
}
