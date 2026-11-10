import { useRouter } from "expo-router";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useLogout } from "@api/hooks/useAuth";
import { AuthLayout } from "@features/auth/AuthLayout";
import { BEST_PLAN, perMonthLabel, usePlanPicker } from "@features/payment/usePlanPicker";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { formatINR } from "@utils/format";
import { Button, Card, EmptyState, PlanCard, Skeleton, Text } from "@ui";

/** Voluntary subscribe / renew screen. (When payment is *required*, the overlay in the app shell takes over.) */
export default function SubscriptionPlans() {
  const t = useTheme();
  const router = useRouter();
  const gate = useAuthStore((s) => s.gate);
  const logout = useLogout();
  const { plans, selected, setSelected, chosen, pay, paying } = usePlanPicker();
  const blocked = gate === "payment";

  return (
    <AuthLayout
      title="Choose your plan"
      subtitle={blocked ? "Your access has ended" : "Choose or extend your plan"}
      onBack={blocked ? undefined : () => router.back()}
      footer={
        <>
          <Button label={chosen ? `Pay ${formatINR(chosen.amount)}` : "Continue"} size="lg" leftIcon="lock-closed" disabled={!chosen} loading={paying} onPress={pay} />
          {blocked && <Button label="Sign out" variant="ghost" size="sm" onPress={() => logout.mutate()} />}
        </>
      }
    >
      <Text variant="bodyLarge" color="textSecondary">One subscription unlocks demands, urgent requests and supplier chat. Payments are processed securely by Razorpay.</Text>
      {plans.isPending && (<View style={{ gap: t.spacing.md }}><Skeleton height={84} radius={16} /><Skeleton height={84} radius={16} /><Skeleton height={84} radius={16} /></View>)}
      {plans.isError && <Card variant="outline"><EmptyState compact title="Couldn't load plans" message={errorMessage(plans.error)} fallbackIcon="cloud-offline-outline" action={{ label: "Try again", onPress: () => void plans.refetch() }} /></Card>}
      {plans.data?.map((p, i) => (
        <PlanCard key={p.key} index={i} label={p.label} price={formatINR(p.amount)} perMonth={p.durationInDays > 31 ? `${perMonthLabel(p)} / month` : undefined} badge={p.key === BEST_PLAN ? "Best value" : undefined} selected={selected === p.key} onSelect={() => setSelected(p.key)} />
      ))}
      <Text variant="bodySmall" color="textSecondary" align="center">After payment, an admin verifies your account (usually within one business day). Renewals extend your remaining time.</Text>
    </AuthLayout>
  );
}
