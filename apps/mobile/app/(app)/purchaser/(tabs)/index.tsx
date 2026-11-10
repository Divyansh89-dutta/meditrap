import { useRouter } from "expo-router";
import { View } from "react-native";
import { useCount } from "@api/hooks/useInfiniteList";
import { useUrgentList } from "@api/hooks/useUrgent";
import { displayName } from "@api/types";
import { AdsCarousel } from "@features/common/AdsCarousel";
import { AnnouncementsCarousel } from "@features/common/AnnouncementsCarousel";
import { AccountStatusCard } from "@features/home/AccountStatusCard";
import { TabScreen } from "@features/navigation/TabScreen";
import { PurchaserUrgentCard } from "@features/purchaser/PurchaserUrgentCard";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { Button, Card, EmptyState, StatCard, Text } from "@ui";

export default function PurchaserHome() {
  const t = useTheme();
  const router = useRouter();
  const name = displayName(useAuthStore((s) => s.user));
  const feed = useUrgentList({});
  const open = useCount(["urgent"], "/urgent-request", { status: "pending" });
  const mine = useCount(["urgent"], "/urgent-request", { scope: "mine", status: "accepted" });
  const refresh = () => { void feed.refetch(); void open.refetch(); void mine.refetch(); };

  return (
    <TabScreen title={`Hello, ${name.split(" ")[0]}`} subtitle="Requests waiting for you" onRefresh={refresh} refreshing={feed.isRefetching}>
      <AccountStatusCard />
      <View style={{ flexDirection: "row", gap: t.spacing.md }}>
        <StatCard label="Open requests" value={open.data ?? 0} icon="flash-outline" index={0} onPress={() => router.push("/purchaser/urgent")} />
        <StatCard label="My active jobs" value={mine.data ?? 0} icon="bag-check-outline" index={1} onPress={() => router.push("/purchaser/urgent")} />
      </View>
      <AdsCarousel />
      <AnnouncementsCarousel />
      <View style={{ gap: t.spacing.md }}>
        <Text variant="labelSmall" color="textSecondary">Newest open requests</Text>
        {feed.items.length === 0 && !feed.isPending
          ? <Card variant="outline"><EmptyState compact title="All caught up" message="New urgent requests from pharmacies will appear here." fallbackIcon="checkmark-done-outline" /></Card>
          : feed.items.slice(0, 3).map((r, i) => <PurchaserUrgentCard key={r._id} r={r} index={i} />)}
        {feed.items.length > 3 && <Button label="See all requests" variant="secondary" size="sm" onPress={() => router.push("/purchaser/urgent")} />}
      </View>
    </TabScreen>
  );
}
