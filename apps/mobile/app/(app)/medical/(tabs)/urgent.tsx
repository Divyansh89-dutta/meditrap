import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useUrgentList } from "@api/hooks/useUrgent";
import type { UrgentStatus } from "@api/types";
import { ListScreen } from "@features/common/ListScreen";
import { UrgentCard } from "@features/common/UrgentCard";
import { Chip } from "@ui";

const FILTERS: { key: UrgentStatus | "all"; label: string }[] = [{ key: "all", label: "All" }, { key: "pending", label: "Open" }, { key: "accepted", label: "Accepted" }, { key: "completed", label: "Done" }];

export default function MyUrgent() {
  const router = useRouter();
  const [f, setF] = useState<(typeof FILTERS)[number]["key"]>("all");
  const q = useUrgentList({ status: f === "all" ? undefined : f });
  return (
    <ListScreen
      title="Urgent requests"
      inTabs
      query={q}
      keyExtractor={(r) => r._id}
      renderItem={(r, i) => <UrgentCard r={r} index={i} href={(id) => router.push({ pathname: "/medical/urgent/[id]", params: { id } })} />}
      header={<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>{FILTERS.map((x) => <Chip key={x.key} label={x.label} selected={f === x.key} onPress={() => setF(x.key)} />)}</View>}
      empty={{ title: "No urgent requests", message: "Need something today? A purchaser can fetch it for you.", icon: "flash-outline", action: { label: "Request now", onPress: () => router.push("/medical/urgent-new") } }}
      fab={{ label: "New urgent request", icon: "flash", actions: [{ label: "New urgent request", icon: "flash", onPress: () => router.push("/medical/urgent-new") }] }}
    />
  );
}
