import type { AccessInfo } from "@api/types";
import { fmtDate } from "@utils/format";

const DAY = 86_400_000;
const TRIAL_WARN_DAYS = 14;
const PLAN_WARN_DAYS = 7;

export interface SubscriptionNotice {
  kind: "trial" | "renews" | "expiring" | "expired";
  severity: "info" | "warning" | "error";
  message: string;
  /** Label of the button that opens the plans screen; none when the store renews the plan by itself. */
  action?: "Subscribe" | "Renew";
}

/**
 * What, if anything, the user should be told about their subscription (pharmacies and purchasers).
 * Far from the end, or in a state the payment gate already handles (pending payment / verification): nothing.
 */
export function subscriptionNotice(access: AccessInfo | null | undefined, now = new Date()): SubscriptionNotice | null {
  if (!access || access.accountStatus !== "active") return null;

  if (access.subscriptionEndDate) {
    const end = new Date(access.subscriptionEndDate);
    if (end.getTime() <= now.getTime()) return { kind: "expired", severity: "error", message: "Your subscription has expired.", action: "Renew" };
    const days = Math.ceil((end.getTime() - now.getTime()) / DAY);
    if (days > PLAN_WARN_DAYS) return null;
    if (access.autoRenews) return { kind: "renews", severity: "info", message: `Your plan renews on ${fmtDate(access.subscriptionEndDate)}.` };
    return {
      kind: "expiring",
      severity: days <= 1 ? "error" : "warning",
      message: days <= 1 ? "Your subscription expires tomorrow. Renew now." : `Your subscription expires in ${days} days. Renew now.`,
      action: "Renew",
    };
  }

  if (access.trial.active && access.trial.daysRemaining <= TRIAL_WARN_DAYS) {
    const d = access.trial.daysRemaining;
    return { kind: "trial", severity: "warning", message: `Your free trial ends in ${d} ${d === 1 ? "day" : "days"}. Subscribe to keep access.`, action: "Subscribe" };
  }
  return null;
}

/** Whether the Profile tab should carry a dot: something needs the user's action (an auto-renewing plan does not). */
export const needsAttention = (n: SubscriptionNotice | null) => n !== null && n.kind !== "renews";
