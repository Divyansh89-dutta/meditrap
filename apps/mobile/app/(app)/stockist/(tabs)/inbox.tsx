import { useState } from "react";
import { View } from "react-native";
import { useInbox } from "@api/hooks/useDemands";
import type { SupplierStatus } from "@api/types";
import { ListScreen } from "@features/common/ListScreen";
import { InboxCard } from "@features/stockist/InboxCard";
import { Chip } from "@ui";

const FILTERS: { key: SupplierStatus | "all"; label: string }[] = [{ key: "all", label: "All" }, { key: "sent", label: "New" }, { key: "accepted", label: "Accepted" }, { key: "dispatched", label: "Dispatched" }, { key: "completed", label: "Done" }];

export default function Inbox() {
  const [f, setF] = useState<(typeof FILTERS)[number]["key"]>("all");
  const q = useInbox(f === "all" ? undefined : f);
  return (
    <ListScreen
      title="Demand inbox"
      subtitle={q.total ? `${q.total} demands` : undefined}
      inTabs
      query={q}
      keyExtractor={(s) => s._id}
      renderItem={(s, i) => <InboxCard s={s} index={i} />}
      header={<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>{FILTERS.map((x) => <Chip key={x.key} label={x.label} selected={f === x.key} onPress={() => setF(x.key)} />)}</View>}
      empty={{ title: f === "all" ? "Your inbox is empty" : "Nothing here", message: "Demands for medicines you carry arrive here automatically.", icon: "mail-outline" }}
    />
  );
}
