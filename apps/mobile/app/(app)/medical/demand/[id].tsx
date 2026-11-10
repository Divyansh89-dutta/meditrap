import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { errorMessage } from "@api/errors";
import { useDemand } from "@api/hooks/useDemands";
import type { StockistRef } from "@api/types";
import { ChatView } from "@features/common/ChatView";
import { useTheme } from "@theme";
import { fmtDateTime } from "@utils/format";
import { Card, Chip, EmptyState, Header, Icon, Skeleton, StatusBadge, Text } from "@ui";

export default function DemandDetail() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useDemand(id!);
  const [chatWith, setChatWith] = useState<string | null>(null);
  const d = q.data;
  const stockists = (d?.supplierDemands ?? []).map((s) => s.stockistId as StockistRef);
  const active = chatWith ?? stockists[0]?._id ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header title="Demand" subtitle={d ? fmtDateTime(d.createdAt) : undefined} onBack={() => router.back()} />
      {q.isPending ? <View style={{ padding: t.spacing.lg, gap: 12 }}><Skeleton height={140} radius={16} /><Skeleton height={80} radius={16} /></View>
        : q.isError || !d ? <EmptyState title="Couldn't load this demand" message={errorMessage(q.error)} fallbackIcon="alert-circle-outline" action={{ label: "Retry", onPress: () => void q.refetch() }} />
        : (
          <>
            <ScrollView style={{ flexGrow: 0, maxHeight: active ? "52%" : undefined }} contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.md }}>
              <Text variant="labelSmall" color="textSecondary">Items</Text>
              {d.lines.map((l, i) => (
                <Card key={i} index={i} animateIn>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text variant="titleMedium">{l.name} <Text variant="bodyMedium" color="textSecondary">× {l.qty}</Text></Text>
                      {l.matchedMedicineName && l.matchedMedicineName !== l.name && <Text variant="bodySmall" color="textSecondary">Matched: {l.matchedMedicineName}</Text>}
                    </View>
                    <StatusBadge status={l.status} />
                  </View>
                  <Text variant="bodyMedium" color={l.assignedStockistNames.length ? "text" : "textSecondary"} style={{ marginTop: 6 }}>
                    {l.assignedStockistNames.length ? `Sent to ${l.assignedStockistNames.join(", ")}` : "No stockist carries this yet"}
                  </Text>
                </Card>
              ))}
              {d.note && <Card variant="outline"><Text variant="bodyMedium" color="textSecondary">Note: {d.note}</Text></Card>}
              {stockists.length > 0 && <Text variant="labelSmall" color="textSecondary">Stockist responses</Text>}
              {d.supplierDemands.map((s) => {
                const st = s.stockistId as StockistRef;
                return (
                  <Card key={s._id} variant="glass">
                    <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }}>
                      <Icon name="cube-outline" size={22} color="primaryText" />
                      <View style={{ flex: 1 }}><Text variant="titleMedium">{st.name}</Text><Text variant="bodySmall" color="textSecondary">{s.items.map((i) => `${i.name} × ${i.qty}`).join(" · ")}</Text></View>
                      <StatusBadge status={s.status} />
                    </View>
                  </Card>
                );
              })}
            </ScrollView>
            {active ? (
              <View style={{ flex: 1, borderTopWidth: 1, borderTopColor: t.colors.border }}>
                {stockists.length > 1 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ padding: t.spacing.md, gap: 8 }}>
                    {stockists.map((s) => <Chip key={s._id} label={s.name} icon="chatbubble-outline" selected={active === s._id} onPress={() => setChatWith(s._id)} />)}
                  </ScrollView>
                )}
                <ChatView key={active} scope={{ kind: "demand", demandId: id!, stockistId: active }} />
              </View>
            ) : <EmptyState compact title="No stockist to chat with" message="When a stockist carries your items, you can chat here." fallbackIcon="chatbubbles-outline" />}
          </>
        )}
    </View>
  );
}
