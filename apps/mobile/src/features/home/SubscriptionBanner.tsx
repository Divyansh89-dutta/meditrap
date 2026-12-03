import { View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useTheme } from "@theme";
import { fmtDate, humanize } from "@utils/format";
import { Badge, Button, Icon, Text } from "@ui";

interface Props { plan: string | null; endDate: string; autoRenews?: boolean; onRenew: () => void }

const DAY = 86_400_000;

/** Current plan and expiry; nudges renewal inside the last 7 days. */
export function SubscriptionBanner({ plan, endDate, autoRenews, onRenew }: Props) {
  const t = useTheme();
  const expired = new Date(endDate).getTime() <= Date.now();
  const days = Math.max(0, Math.ceil((new Date(endDate).getTime() - Date.now()) / DAY));
  const soon = expired || (days <= 7 && !autoRenews); // a subscription that renews itself needs no nudge
  return (
    <Animated.View entering={FadeInDown.springify().damping(18)} accessible accessibilityLabel={expired ? `${plan ? humanize(plan) : "Subscription"} plan expired` : `${plan ? humanize(plan) : "Active"} plan, ${days} days remaining`}
      style={{ borderRadius: t.radius.lg, borderWidth: 1, borderColor: soon ? t.colors.warning : t.colors.glassBorder, backgroundColor: soon ? t.colors.warningBg : t.colors.glass, padding: t.spacing.lg, gap: t.spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }}>
        <Icon name="ribbon-outline" size={22} color={soon ? "warningText" : "primaryText"} />
        <View style={{ flex: 1 }}>
          <Text variant="titleMedium">{plan ? `${humanize(plan)} plan` : "Subscription"}</Text>
          <Text variant="bodySmall" color="textSecondary">{expired ? `Expired on ${fmtDate(endDate)}` : days === 0 ? "Ends today" : `${autoRenews ? "Renews" : "Ends"} ${fmtDate(endDate)} · ${days} ${days === 1 ? "day" : "days"} left`}</Text>
        </View>
        <Badge label={expired ? "Expired" : soon ? "Ending soon" : "Active"} tone={expired ? "error" : soon ? "warning" : "success"} dot />
      </View>
      {soon && <Button label="Renew now" size="sm" onPress={onRenew} />}
    </Animated.View>
  );
}
