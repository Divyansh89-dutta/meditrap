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

  if (access.subscriptionEndDate && new Date(access.subscriptionEndDate) > new Date())
    return <SubscriptionBanner plan={access.subscriptionPlan} endDate={access.subscriptionEndDate} autoRenews={access.autoRenews} onRenew={toPlans} />;
  if (!access.trial.endDate) return null;
  return <TrialBanner daysRemaining={access.trial.active ? access.trial.daysRemaining : 0} onUpgrade={toPlans} />;
}
