import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useDemandList } from "@api/hooks/useDemands";
import { ListScreen } from "@features/common/ListScreen";
import { DemandCard } from "@features/medical/DemandCard";
import { Chip } from "@ui";

const RANGES = [{ key: "all", label: "All time", days: Infinity }, { key: "7", label: "7 days", days: 7 }, { key: "30", label: "30 days", days: 30 }] as const;

export default function Demands() {
  const router = useRouter();
  const q = useDemandList();
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("all");
  const days = RANGES.find((r) => r.key === range)!.days;
  const items = useMemo(() => q.items.filter((d) => Date.now() - new Date(d.createdAt).getTime() <= days * 86_400_000), [q.items, days]);

  return (
    <ListScreen
      title="Demands"
      subtitle={q.total ? `${q.total} sent` : undefined}
      inTabs
      query={{ ...q, items }}
      keyExtractor={(d) => d._id}
      renderItem={(d, i) => <DemandCard demand={d} index={i} />}
      header={<View style={{ flexDirection: "row", gap: 8 }}>{RANGES.map((r) => <Chip key={r.key} label={r.label} selected={range === r.key} onPress={() => setRange(r.key)} />)}</View>}
      empty={{ title: range === "all" ? "No demands yet" : "Nothing in this period", message: "Create a demand and matching stockists will be notified.", icon: "document-text-outline", action: { label: "Create demand", onPress: () => router.push("/medical/create-demand") } }}
      fab={{ label: "New demand", actions: [{ label: "New demand", icon: "add", onPress: () => router.push("/medical/create-demand") }] }}
    />
  );
}
