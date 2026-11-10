import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useAdminUsers, useUserDecision } from "@api/hooks/usePeople";
import type { UserRecord } from "@api/types";
import { ListScreen } from "@features/common/ListScreen";
import { useDebounce } from "@utils/useDebounce";
import { Avatar, Chip, ListItem, SearchBar, StatusBadge, toast } from "@ui";

const FILTERS = [{ key: "", label: "All" }, { key: "pending_admin_verification", label: "To verify" }, { key: "active", label: "Active" }, { key: "pending_payment", label: "Unpaid" }, { key: "rejected", label: "Rejected" }];

export default function AdminUsers() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [f, setF] = useState("");
  const list = useAdminUsers({ search: useDebounce(q, 300), accountStatus: f, role: "medical_owner" });
  const decide = useUserDecision();
  const act = (u: UserRecord, verb: "approve" | "decline") =>
    decide.mutate({ id: u._id, verb }, { onSuccess: () => toast.success(verb === "approve" ? `${u.medicalName} approved` : `${u.medicalName} rejected`), onError: (e) => toast.error("Couldn't update", { message: errorMessage(e) }) });

  return (
    <ListScreen
      title="Pharmacies"
      subtitle={list.total ? `${list.total} accounts` : undefined}
      inTabs
      query={list}
      keyExtractor={(u) => u._id}
      renderItem={(u) => (
        <ListItem
          title={u.medicalName}
          subtitle={`${u.ownerName} · ${u.email}`}
          leading={<Avatar name={u.medicalName} size={44} />}
          trailing={<StatusBadge status={u.accountStatus} />}
          onPress={() => router.push({ pathname: "/admin/review/[model]/[id]", params: { model: "user", id: u._id, name: u.medicalName, email: u.email } })}
          rightActions={[{ label: "Approve", icon: "checkmark", tone: "success", onPress: () => act(u, "approve") }, { label: "Reject", icon: "close", tone: "error", onPress: () => act(u, "decline") }]}
        />
      )}
      header={<><SearchBar value={q} onChangeText={setQ} placeholder="Search name or email" /><View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>{FILTERS.map((x) => <Chip key={x.key} label={x.label} selected={f === x.key} onPress={() => setF(x.key)} />)}</View></>}
      empty={{ title: "No accounts found", message: "Try a different search or filter.", icon: "people-outline" }}
    />
  );
}
