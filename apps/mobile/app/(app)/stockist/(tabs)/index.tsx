import { useRouter } from "expo-router";
import { View } from "react-native";
import { useInbox } from "@api/hooks/useDemands";
import { useCount } from "@api/hooks/useInfiniteList";
import { displayName } from "@api/types";
import { AnnouncementsCarousel } from "@features/common/AnnouncementsCarousel";
import { TabScreen } from "@features/navigation/TabScreen";
import { InboxCard } from "@features/stockist/InboxCard";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { Button, Card, EmptyState, StatCard, Text } from "@ui";

export default function StockistDashboard() {
  const t = useTheme();
  const router = useRouter();
  const name = displayName(useAuthStore((s) => s.user));
  const inbox = useInbox();
  const total = useCount(["inbox"], "/demand");
  const fresh = useCount(["inbox"], "/demand", { status: "sent" });
  const accepted = useCount(["inbox"], "/demand", { status: "accepted" });
  const refresh = () => { void inbox.refetch(); void total.refetch(); void fresh.refetch(); void accepted.refetch(); };

  return (
    <TabScreen title={`Hello, ${name.split(" ")[0]}`} subtitle="Your supplier dashboard" onRefresh={refresh} refreshing={inbox.isRefetching}>
      <View style={{ flexDirection: "row", gap: t.spacing.md }}>
        <StatCard label="Received" value={total.data ?? 0} icon="mail-outline" index={0} onPress={() => router.push("/stockist/inbox")} />
        <StatCard label="New" value={fresh.data ?? 0} icon="sparkles-outline" index={1} onPress={() => router.push("/stockist/inbox")} />
      </View>
      <View style={{ flexDirection: "row", gap: t.spacing.md }}>
        <StatCard label="Accepted" value={accepted.data ?? 0} icon="checkmark-circle-outline" index={2} onPress={() => router.push("/stockist/inbox")} />
      </View>
      <AnnouncementsCarousel />
      <View style={{ gap: t.spacing.md }}>
        <Text variant="labelSmall" color="textSecondary">Latest demands</Text>
        {inbox.items.length === 0 && !inbox.isPending
          ? <Card variant="outline"><EmptyState compact title="No demands yet" message="Add the medicines you carry in Profile so pharmacies can find you." fallbackIcon="mail-outline" action={{ label: "Open profile", onPress: () => router.push("/stockist/profile") }} /></Card>
          : inbox.items.slice(0, 4).map((s, i) => <InboxCard key={s._id} s={s} index={i} />)}
        {inbox.items.length > 4 && <Button label="Open inbox" variant="secondary" size="sm" onPress={() => router.push("/stockist/inbox")} />}
      </View>
    </TabScreen>
  );
}
