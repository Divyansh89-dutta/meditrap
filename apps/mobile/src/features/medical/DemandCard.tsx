import { prefetchDetail } from "@api/prefetch";
import { useRouter } from "expo-router";
import { memo, useState } from "react";
import { View } from "react-native";
import type { Demand } from "@api/types";
import { useTheme } from "@theme";
import { timeAgo } from "@utils/format";
import { ActionSheet, Badge, Card, Icon, Text } from "@ui";

/** Summary row for one demand: items, how many found a stockist, and when. */
function DemandCardBase({ demand, index }: { demand: Demand; index?: number }) {
  const t = useTheme();
  const router = useRouter();
  const matched = demand.lines.filter((l) => l.status === "assigned").length;
  const total = demand.lines.length;
  const allMatched = matched === total;
  const [menu, setMenu] = useState(false);
  const open = () => router.push({ pathname: "/medical/demand/[id]", params: { id: demand._id } });
  const again = () => router.push({ pathname: "/medical/create-demand", params: { lines: JSON.stringify(demand.lines.map((l) => ({ name: l.name, qty: l.qty }))) } });
  const first = demand.lines.slice(0, 2).map((l) => l.name).join(", ") + (total > 2 ? ` +${total - 2} more` : "");
  return (
    <>
    <Card index={index} onPress={open} onPressIn={() => prefetchDetail(["demands", "one", demand._id], `/demand/${demand._id}`)} onLongPress={() => setMenu(true)} accessibilityLabel={`Demand with ${total} items, ${matched} matched, ${timeAgo(demand.createdAt)}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }}>
        <View style={{ width: 44, height: 44, borderRadius: t.radius.md, backgroundColor: t.colors.glass, alignItems: "center", justifyContent: "center" }}>
          <Icon name="document-text-outline" size={22} color="primaryText" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="titleMedium" numberOfLines={1}>{first}</Text>
          <Text variant="bodySmall" color="textSecondary">{total} {total === 1 ? "item" : "items"} · {timeAgo(demand.createdAt)}</Text>
        </View>
        <Badge label={matched === 0 ? "No match" : allMatched ? "All matched" : `${matched}/${total} matched`} tone={matched === 0 ? "error" : allMatched ? "success" : "warning"} />
      </View>
    </Card>
    <ActionSheet visible={menu} onClose={() => setMenu(false)} title="Demand" actions={[{ label: "Open", icon: "open-outline", onPress: open }, { label: "Send again", icon: "repeat", onPress: again }]} />
    </>
  );
}

/** Rows get the same query-cache objects between renders, so memo skips re-rendering unchanged rows. */
export const DemandCard = memo(DemandCardBase);
