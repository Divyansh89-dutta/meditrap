import { useRouter } from "expo-router";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useLogout } from "@api/hooks/useAuth";
import { AuthLayout } from "@features/auth/AuthLayout";
import { SubscriptionDisclosure } from "@features/billing/SubscriptionDisclosure";
import { BEST_PLAN, usePlanPicker } from "@features/billing/usePlanPicker";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { Button, Card, EmptyState, PlanCard, Skeleton, Text } from "@ui";

/** Voluntary subscribe / renew screen. (When payment is *required*, the overlay in the app shell takes over.) */
export default function SubscriptionPlans() {
  const t = useTheme();
  const router = useRouter();
  const gate = useAuthStore((s) => s.gate);
  const logout = useLogout();
  const p = usePlanPicker();
  const blocked = gate === "payment";

  return (
    <AuthLayout
      title="Choose your plan"
      subtitle={blocked ? "Your access has ended" : "Choose or extend your plan"}
      onBack={blocked ? undefined : () => router.back()}
      footer={
        <>
          <Button label={p.chosen ? `Subscribe · ${p.chosen.priceLabel}` : "Continue"} size="lg" leftIcon="lock-closed" disabled={!p.chosen} loading={p.paying} onPress={() => void p.pay()} />
          {p.mode === "store" && <Button label="Restore purchases" variant="ghost" size="sm" disabled={p.paying} onPress={() => void p.restorePurchases()} />}
          {blocked && <Button label="Sign out" variant="ghost" size="sm" onPress={() => logout.mutate()} />}
        </>
      }
    >
      <Text variant="bodyLarge" color="textSecondary">One subscription unlocks demands, urgent requests and supplier chat.</Text>
      {p.mode === "none" && <Card variant="outline"><EmptyState compact title="Subscribe in the mobile app" message="Plans are bought in the iOS and Android apps." fallbackIcon="phone-portrait-outline" /></Card>}
      {p.isPending && (<View style={{ gap: t.spacing.md }}><Skeleton height={84} radius={16} /><Skeleton height={84} radius={16} /><Skeleton height={84} radius={16} /></View>)}
      {p.isError && <Card variant="outline"><EmptyState compact title="Couldn't load plans" message={errorMessage(p.error)} fallbackIcon="cloud-offline-outline" action={{ label: "Try again", onPress: p.refetch }} /></Card>}
      {!p.isPending && !p.isError && p.mode === "store" && p.rows.length === 0 && (
        <Card variant="outline"><EmptyState compact title="Plans aren't available yet" message="The store didn't return any plans. Check your connection and try again." fallbackIcon="storefront-outline" action={{ label: "Try again", onPress: p.refetch }} /></Card>
      )}
      {p.rows.map((r, i) => (
        <PlanCard key={r.key} index={i} label={r.label} price={r.priceLabel} perMonth={r.perMonthLabel ? `${r.perMonthLabel} / month` : undefined} badge={r.key === BEST_PLAN ? "Best value" : undefined} selected={p.selected === r.key} onSelect={() => p.setSelected(r.key)} />
      ))}
      <SubscriptionDisclosure />
    </AuthLayout>
  );
}
