import { humanize } from "@utils/format";
import { Badge, type BadgeTone } from "../Badge";

const TONES: Record<string, BadgeTone> = {
  // success
  active: "success", approved: "success", accepted: "success", completed: "success", paid: "success", captured: "success", verified: "success",
  // waiting
  pending: "warning", processing: "warning", pending_payment: "warning", pending_admin_verification: "warning", unpaid: "warning", created: "warning", authorized: "warning",
  // in motion
  sent: "info", dispatched: "info",
  // bad
  rejected: "error", declined: "error", cancelled: "error", failed: "error", expired: "error", subscription_expired: "error", trial_expired: "error",
  // neutral
  refunded: "neutral", unmatched: "neutral", matched: "info", assigned: "success",
};
const LABELS: Record<string, string> = {
  pending_admin_verification: "Awaiting verification",
  pending_payment: "Payment due",
  subscription_expired: "Subscription expired",
  trial_expired: "Trial ended",
};
const PULSING = new Set(["processing", "pending", "sent", "dispatched"]);

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const key = status.toLowerCase();
  return <Badge label={label ?? LABELS[key] ?? humanize(key)} tone={TONES[key] ?? "neutral"} pulse={PULSING.has(key)} />;
}
