import { useLocalSearchParams, useRouter } from "expo-router";
import { ScrollView, View } from "react-native";
import { errorMessage } from "@api/errors";
import { useStockistDemand } from "@api/hooks/useDemands";
import { ChatView } from "@features/common/ChatView";
import { InboxCard } from "@features/stockist/InboxCard";
import { useTheme } from "@theme";
import { fmtDateTime } from "@utils/format";
import { EmptyState, Header, Skeleton } from "@ui";

export default function OrderDetail() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useStockistDemand(id!);
  const d = q.data;
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header title={d?.purchaserName ?? "Order"} subtitle={d ? fmtDateTime(d.createdAt) : undefined} onBack={() => router.back()} />
      {q.isPending ? <View style={{ padding: t.spacing.lg }}><Skeleton height={140} radius={16} /></View>
        : q.isError || !d ? <EmptyState title="Couldn't load this order" message={errorMessage(q.error)} fallbackIcon="alert-circle-outline" action={{ label: "Retry", onPress: () => void q.refetch() }} />
        : (
          <>
            <ScrollView style={{ flexGrow: 0, maxHeight: "50%" }} contentContainerStyle={{ padding: t.spacing.lg }}>
              <InboxCard index={0} s={{ ...d.supplierDemand, originalDemandId: { _id: d._id, purchaserName: d.purchaserName, note: d.note, createdAt: d.createdAt } }} />
            </ScrollView>
            <View style={{ flex: 1, borderTopWidth: 1, borderTopColor: t.colors.border }}><ChatView scope={{ kind: "demand", demandId: id! }} /></View>
          </>
        )}
    </View>
  );
}
