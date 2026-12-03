import { useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { useAds } from "@api/hooks/useAds";
import { useDemandList } from "@api/hooks/useDemands";
import { prefetchList, useCount } from "@api/hooks/useInfiniteList";
import { displayName } from "@api/types";
import { AccountStatusCard } from "@features/home/AccountStatusCard";
import { AdsCarousel } from "@features/common/AdsCarousel";
import { AnnouncementsCarousel } from "@features/common/AnnouncementsCarousel";
import { DemandCard } from "@features/medical/DemandCard";
import { TabScreen } from "@features/navigation/TabScreen";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { Card, EmptyState, Icon, StatCard, Text, type IconName } from "@ui";

function Action({ icon, label, hint, onPress }: { icon: IconName; label: string; hint: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Card variant="glass" onPress={onPress} style={{ flex: 1, minWidth: 100 }} accessibilityLabel={`${label}. ${hint}`}>
      <View style={{ gap: t.spacing.sm }}>
        <Icon name={icon} size={26} color="primaryText" />
        <Text variant="titleMedium">{label}</Text>
        <Text variant="bodySmall" color="textSecondary">{hint}</Text>
      </View>
    </Card>
  );
}

export default function MedicalHome() {
  const t = useTheme();
  const router = useRouter();
  const name = displayName(useAuthStore((s) => s.user));
  const demands = useDemandList();
  const total = useCount(["demands"], "/demand");
  const open = useCount(["urgent"], "/urgent-request", { status: "pending" });
  const ads = useAds();
  // The Urgent tab ("all" filter) is the next likely stop: warm its first page now, with the exact key it will read.
  useEffect(() => { prefetchList(["urgent"], "/urgent-request"); }, []);
  const refresh = () => { void demands.refetch(); void total.refetch(); void open.refetch(); void ads.refetch(); };

  return (
    <TabScreen title={`Hello, ${name.split(" ")[0]}`} subtitle="What do you need today?" onRefresh={refresh} refreshing={demands.isRefetching}>
      <AccountStatusCard />
      <View style={{ flexDirection: "row", gap: t.spacing.md }}>
        <StatCard label="Demands sent" value={total.data ?? 0} icon="document-text-outline" index={0} onPress={() => router.push("/medical/demands")} />
        <StatCard label="Open urgent" value={open.data ?? 0} icon="flash-outline" index={1} onPress={() => router.push("/medical/urgent")} />
      </View>
      <View style={{ flexDirection: "row", gap: t.spacing.md }}>
        <Action icon="add-circle-outline" label="New demand" hint="Order from stockists" onPress={() => router.push("/medical/create-demand")} />
        <Action icon="flash-outline" label="Urgent" hint="Need it today" onPress={() => router.push("/medical/urgent-new")} />
      </View>
      <AdsCarousel />
      <AnnouncementsCarousel />
      <View style={{ gap: t.spacing.md }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text variant="labelSmall" color="textSecondary">Recent demands</Text>
          {demands.items.length > 0 && <Text variant="labelLarge" color="primaryText" onPress={() => router.push("/medical/demands")} accessibilityRole="link">See all</Text>}
        </View>
        {demands.items.length === 0 && !demands.isPending ? (
          <Card variant="outline"><EmptyState compact title="No demands yet" message="Send your first demand and we'll match it with stockists." action={{ label: "Create demand", onPress: () => router.push("/medical/create-demand") }} /></Card>
        ) : demands.items.slice(0, 3).map((d, i) => <DemandCard key={d._id} demand={d} index={i} />)}
      </View>
    </TabScreen>
  );
}
