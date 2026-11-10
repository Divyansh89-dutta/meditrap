import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useCreateOrder, usePlans } from "@api/hooks/usePayment";
import { useLogout } from "@api/hooks/useAuth";
import { AuthLayout } from "@features/auth/AuthLayout";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { formatINR } from "@utils/format";
import { Button, Card, EmptyState, PlanCard, Skeleton, Text, toast } from "@ui";

const BEST = "yearly";

export default function SubscriptionPlans() {
  const t = useTheme();
  const router = useRouter();
  const gate = useAuthStore((s) => s.gate);
  const access = useAuthStore((s) => s.access);
  const plans = usePlans();
  const createOrder = useCreateOrder();
  const logout = useLogout();
  const [selected, setSelected] = useState<string>(BEST);
  const chosen = plans.data?.find((p) => p.key === selected);

  const blocked = gate === "payment";
  const subtitle = blocked
    ? access?.trial.endDate && !access.subscriptionEndDate ? "Your free trial has ended" : "Your subscription has ended"
    : "Choose or extend your plan";

  const pay = () => {
    if (!chosen) return;
    createOrder.mutate(chosen.key, {
      onSuccess: (o) => router.push({ pathname: "/payment", params: { orderId: o.orderId, amount: String(o.amount), currency: o.currency, keyId: o.keyId, planKey: o.plan.key, planLabel: o.plan.label } }),
      onError: (e) => toast.error("Couldn't start payment", { message: errorMessage(e) }),
    });
  };

  return (
    <AuthLayout
      title="Choose your plan"
      subtitle={subtitle}
      onBack={blocked ? undefined : () => router.back()}
      footer={
        <>
          <Button label={chosen ? `Pay ${formatINR(chosen.amount)}` : "Continue"} size="lg" leftIcon="lock-closed" disabled={!chosen} loading={createOrder.isPending} onPress={pay} />
          {blocked && <Button label="Sign out" variant="ghost" size="sm" onPress={() => logout.mutate()} />}
        </>
      }
    >
      <Text variant="bodyLarge" color="textSecondary">One subscription unlocks demands, urgent requests and supplier chat. Payments are processed securely by Razorpay.</Text>
      {plans.isPending && (<View style={{ gap: t.spacing.md }}><Skeleton height={84} radius={16} /><Skeleton height={84} radius={16} /><Skeleton height={84} radius={16} /></View>)}
      {plans.isError && (
        <Card variant="outline"><EmptyState compact title="Couldn't load plans" message={errorMessage(plans.error)} fallbackIcon="cloud-offline-outline" action={{ label: "Try again", onPress: () => void plans.refetch() }} /></Card>
      )}
      {plans.data?.map((p, i) => {
        const months = Math.max(1, Math.round(p.durationInDays / 30.4167)); // 365d = 12 months, 90d = 3
        const perMonth = formatINR(Math.round(p.amount / months));
        return (
          <PlanCard
            key={p.key}
            index={i}
            label={p.label}
            price={formatINR(p.amount)}
            perMonth={p.durationInDays > 31 ? `${perMonth} / month` : undefined}
            badge={p.key === BEST ? "Best value" : undefined}
            selected={selected === p.key}
            onSelect={() => setSelected(p.key)}
          />
        );
      })}
      <Text variant="bodySmall" color="textSecondary" align="center">After payment, an admin verifies your account (usually within one business day). Renewals extend your remaining time.</Text>
    </AuthLayout>
  );
}
