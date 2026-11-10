import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useReport } from "@api/hooks/useAdmin";
import { errorMessage } from "@api/errors";
import { BarChart } from "@features/common/BarChart";
import { useTheme } from "@theme";
import { formatINR } from "@utils/format";
import { Card, Chip, EmptyState, Header, Skeleton, Text } from "@ui";

const monthLabel = (m: string) => new Date(`${m}-01`).toLocaleDateString("en-IN", { month: "short" });

export default function Report() {
  const t = useTheme();
  const router = useRouter();
  const [months, setMonths] = useState(6);
  const q = useReport(months);
  const rows = q.data ?? [];
  const sum = (k: "demands" | "urgentRequests" | "medicalOwners" | "purchasers" | "stockists" | "revenuePaise") => rows.reduce((a, r) => a + r[k], 0);
  const series = (k: "demands" | "urgentRequests" | "medicalOwners") => rows.map((r) => ({ label: monthLabel(r.month), value: r[k] }));

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header title="Reports" subtitle="Month by month" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: 40 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>{[3, 6, 12].map((m) => <Chip key={m} label={`${m} months`} selected={months === m} onPress={() => setMonths(m)} />)}</View>
        {q.isPending ? <Skeleton height={200} radius={16} /> : q.isError ? <EmptyState title="Couldn't load the report" message={errorMessage(q.error)} fallbackIcon="alert-circle-outline" action={{ label: "Retry", onPress: () => void q.refetch() }} /> : (
          <>
            <Card><Text variant="labelSmall" color="textSecondary">Revenue</Text><Text variant="displayMedium">{formatINR(sum("revenuePaise"))}</Text><BarChart data={rows.map((r) => ({ label: monthLabel(r.month), value: r.revenuePaise / 100 }))} format={(n) => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(n))} /></Card>
            <Card><Text variant="labelSmall" color="textSecondary">Demands sent · {sum("demands")}</Text><BarChart data={series("demands")} /></Card>
            <Card><Text variant="labelSmall" color="textSecondary">Urgent requests · {sum("urgentRequests")}</Text><BarChart data={series("urgentRequests")} /></Card>
            <Card><Text variant="labelSmall" color="textSecondary">New pharmacies · {sum("medicalOwners")}</Text><BarChart data={series("medicalOwners")} /></Card>
            <Card variant="outline">
              <Text variant="labelSmall" color="textSecondary">Sign-ups in this period</Text>
              <Text variant="bodyLarge" style={{ marginTop: 4 }}>{sum("medicalOwners")} pharmacies · {sum("purchasers")} purchasers · {sum("stockists")} stockists</Text>
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}
