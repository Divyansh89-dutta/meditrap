import { useRouter } from "expo-router";
import { View } from "react-native";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { Button, Card, ProgressBar, Text } from "@ui";

const TRIAL_DAYS = 90;
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Trial countdown or subscription expiry for pharmacies and purchasers. Hidden for other roles. */
export function AccountStatusCard() {
  const t = useTheme();
  const router = useRouter();
  const access = useAuthStore((s) => s.access);
  if (!access) return null;

  if (access.subscriptionEndDate && new Date(access.subscriptionEndDate) > new Date()) {
    return (
      <Card variant="glass">
        <Text variant="labelSmall" color="primaryText">Subscription</Text>
        <Text variant="titleLarge" style={{ marginTop: 2 }}>{access.subscriptionPlan ? `${access.subscriptionPlan[0]!.toUpperCase()}${access.subscriptionPlan.slice(1)} plan` : "Active"}</Text>
        <Text variant="bodyMedium" color="textSecondary">Renews by {fmt(access.subscriptionEndDate)}</Text>
      </Card>
    );
  }
  if (!access.trial.endDate) return null;
  const days = access.trial.daysRemaining;
  const tone = days <= 7 ? "warning" : "primary";
  return (
    <Card variant="glass" accessibilityLabel={`Free trial: ${days} days remaining`}>
      <View style={{ gap: t.spacing.md }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
          <Text variant="labelSmall" color={days <= 7 ? "warningText" : "primaryText"}>Free trial</Text>
          <Text variant="titleMedium">{days} {days === 1 ? "day" : "days"} left</Text>
        </View>
        <ProgressBar progress={days / TRIAL_DAYS} tone={tone} accessibilityLabel="Trial time remaining" />
        {days <= 14 && <Button label="Choose a plan" size="sm" variant={days <= 7 ? "primary" : "secondary"} onPress={() => router.push("/subscription-plans")} />}
      </View>
    </Card>
  );
}
