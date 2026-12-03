import { useRouter } from "expo-router";
import { useAuthStore } from "@store/authStore";
import { SubscriptionBanner } from "./SubscriptionBanner";
import { TrialBanner } from "./TrialBanner";

/** Trial countdown or subscription status for pharmacies and purchasers. Renders nothing for other roles. */
export function AccountStatusCard() {
  const router = useRouter();
  const access = useAuthStore((s) => s.access);
  if (!access) return null;
  const toPlans = () => router.push("/subscription-plans");

  // Any subscription date means a paid plan: still running, or ended (never show an ended plan as "trial ended").
  if (access.subscriptionEndDate)
    return <SubscriptionBanner plan={access.subscriptionPlan} endDate={access.subscriptionEndDate} autoRenews={access.autoRenews} onRenew={toPlans} />;
  if (!access.trial.endDate) return null;
  return <TrialBanner daysRemaining={access.trial.active ? access.trial.daysRemaining : 0} onUpgrade={toPlans} />;
}
