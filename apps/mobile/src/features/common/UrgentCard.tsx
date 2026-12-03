import { View } from "react-native";
import { prefetchDetail } from "@api/prefetch";
import type { UrgentRequest } from "@api/types";
import { useTheme } from "@theme";
import { timeAgo } from "@utils/format";
import { Card, Icon, StatusBadge, Text } from "@ui";

export function UrgentCard({ r, index, href }: { r: UrgentRequest; index: number; href: (id: string) => void }) {
  const t = useTheme();
  const first = r.items.slice(0, 2).map((i) => i.name).join(", ") + (r.items.length > 2 ? ` +${r.items.length - 2}` : "");
  return (
    <Card index={index} onPress={() => href(r._id)} onPressIn={() => prefetchDetail(["urgent", "one", r._id], `/urgent-request/${r._id}`)} accessibilityLabel={`Urgent request: ${first}. ${r.status}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }}>
        <View style={{ width: 44, height: 44, borderRadius: t.radius.md, backgroundColor: t.colors.warningBg, alignItems: "center", justifyContent: "center" }}><Icon name="flash" size={22} color="warningText" /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="titleMedium" numberOfLines={1}>{first}</Text>
          <Text variant="bodySmall" color="textSecondary">{r.createdByName ? `${r.createdByName} · ` : ""}{timeAgo(r.createdAt)}{r.acceptedByName ? ` · ${r.acceptedByName}` : ""}</Text>
        </View>
        <StatusBadge status={r.status} />
      </View>
    </Card>
  );
}
