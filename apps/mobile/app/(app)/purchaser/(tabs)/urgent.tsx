import { useState } from "react";
import { View } from "react-native";
import { useUrgentList } from "@api/hooks/useUrgent";
import { ListScreen } from "@features/common/ListScreen";
import { PurchaserUrgentCard } from "@features/purchaser/PurchaserUrgentCard";
import { Chip } from "@ui";

/** "Open": everything waiting to be picked up. "Mine": requests this purchaser accepted. */
export default function PurchaserUrgent() {
  const [tab, setTab] = useState<"open" | "mine">("open");
  const q = useUrgentList(tab === "open" ? {} : { scope: "mine" });
  return (
    <ListScreen
      title="Urgent requests"
      subtitle={q.total ? `${q.total} ${tab === "open" ? "open" : "accepted by you"}` : undefined}
      inTabs
      query={q}
      keyExtractor={(r) => r._id}
      renderItem={(r, i) => <PurchaserUrgentCard r={r} index={i} />}
      header={<View style={{ flexDirection: "row", gap: 8 }}><Chip label="Open" icon="flash-outline" selected={tab === "open"} onPress={() => setTab("open")} /><Chip label="Mine" icon="bag-check-outline" selected={tab === "mine"} onPress={() => setTab("mine")} /></View>}
      empty={tab === "open" ? { title: "No open requests", message: "Pull down to refresh. New requests show up here instantly.", icon: "flash-outline" } : { title: "No accepted requests", message: "Accept a request from the Open tab to start.", icon: "bag-check-outline" }}
    />
  );
}
