import { useRouter } from "expo-router";
import { View } from "react-native";
import { useAdminDashboard, useReport } from "@api/hooks/useAdmin";
import { usePendingVerifications } from "@api/hooks/usePeople";
import { PendingCard } from "@features/admin/PendingCard";
import { BarChart } from "@features/common/BarChart";
import { TabScreen } from "@features/navigation/TabScreen";
import { useTheme } from "@theme";
import { formatINR } from "@utils/format";
import { Button, Card, EmptyState, Skeleton, StatCard, Text } from "@ui";

export default function AdminDashboard() {
  const t = useTheme();
  const router = useRouter();
  const d = useAdminDashboard();
  const report = useReport(6);
  const pending = usePendingVerifications();
  const x = d.data;
  const refresh = () => { void d.refetch(); void report.refetch(); void pending.refetch(); };

  return (
    <TabScreen title="Dashboard" subtitle="Operations overview" onRefresh={refresh} refreshing={d.isRefetching}>
      {d.isPending ? <View style={{ gap: t.spacing.md }}><Skeleton height={130} radius={16} /><Skeleton height={130} radius={16} /></View> : x && (
        <>
          <View style={{ flexDirection: "row", gap: t.spacing.md }}>
            <StatCard label="Pharmacies" value={x.users.medicalOwners} icon="storefront-outline" index={0} onPress={() => router.push("/admin/users")} />
            <StatCard label="Awaiting verification" value={x.users.pendingVerification} icon="time-outline" index={1} onPress={() => router.push("/admin/medical-management")} />
          </View>
          <View style={{ flexDirection: "row", gap: t.spacing.md }}>
            <StatCard label="Stockists" value={x.stockists.approved} icon="cube-outline" index={2} onPress={() => router.push("/admin/stockists")} />
            <StatCard label="Demands" value={x.demands.total} icon="document-text-outline" index={3} />
          </View>
          <View style={{ flexDirection: "row", gap: t.spacing.md }}>
            <StatCard label="Active subscriptions" value={x.users.activeSubscriptions} icon="card-outline" index={4} />
            <StatCard label="Revenue" value={x.revenue.totalPaise / 100} prefix="₹" icon="cash-outline" index={5} format={(n) => n.toLocaleString("en-IN")} />
          </View>
        </>
      )}
      <Card>
        <Text variant="labelSmall" color="textSecondary">Revenue, last 6 months</Text>
        {report.data ? <BarChart data={report.data.map((r) => ({ label: r.month.slice(5), value: r.revenuePaise / 100 }))} format={(n) => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(n))} /> : <Skeleton height={140} radius={12} style={{ marginTop: 8 }} />}
        <Text variant="bodySmall" color="textSecondary">Total {formatINR(x?.revenue.totalPaise ?? 0)}</Text>
      </Card>
      <View style={{ gap: t.spacing.md }}>
        <Text variant="labelSmall" color="textSecondary">Needs your attention</Text>
        {pending.data?.length === 0 ? <Card variant="outline"><EmptyState compact title="Nothing waiting" message="Paid accounts appear here for activation." fallbackIcon="checkmark-done-outline" /></Card>
          : pending.data?.slice(0, 3).map((p, i) => <PendingCard key={p._id} p={p} index={i} />)}
        {(pending.data?.length ?? 0) > 3 && <Button label={`See all ${pending.data!.length}`} variant="secondary" size="sm" onPress={() => router.push("/admin/medical-management")} />}
      </View>
    </TabScreen>
  );
}
