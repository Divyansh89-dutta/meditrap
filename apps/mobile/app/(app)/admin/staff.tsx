import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useDeleteStaff, useStaffDecision, useStaffList } from "@api/hooks/usePeople";
import type { StaffRecord } from "@api/types";
import { ListScreen } from "@features/common/ListScreen";
import { Avatar, Chip, ConfirmModal, ListItem, StatusBadge, toast } from "@ui";

const FILTERS = [{ key: "", label: "All" }, { key: "pending", label: "Pending" }, { key: "approved", label: "Approved" }, { key: "declined", label: "Declined" }];

export default function StaffAdmin() {
  const router = useRouter();
  const [f, setF] = useState("");
  const [del, setDel] = useState<StaffRecord | null>(null);
  const list = useStaffList(f);
  const decide = useStaffDecision();
  const remove = useDeleteStaff();
  const act = (s: StaffRecord, verb: "approve" | "decline") =>
    decide.mutate({ id: s._id, verb }, { onSuccess: () => toast.success(verb === "approve" ? `${s.fullName} approved` : `${s.fullName} declined`), onError: (e) => toast.error("Couldn't update", { message: errorMessage(e) }) });

  return (
    <>
      <ListScreen
        title="Staff"
        subtitle={list.total ? `${list.total} people` : undefined}
        onBack={() => router.back()}
        query={list}
        keyExtractor={(s) => s._id}
        renderItem={(s) => (
          <ListItem
            title={s.fullName}
            subtitle={`${s.workForName} · ${s.workForType === "stockist" ? "Stockist" : "Pharmacy"}`}
            leading={<Avatar name={s.fullName} size={44} />}
            trailing={<StatusBadge status={s.approvalStatus} />}
            onPress={() => router.push({ pathname: "/admin/review/[model]/[id]", params: { model: "staff", id: s._id, name: s.fullName, email: s.email ?? "" } })}
            rightActions={[{ label: "Approve", icon: "checkmark", tone: "success", onPress: () => act(s, "approve") }, { label: "Decline", icon: "close", tone: "primary", onPress: () => act(s, "decline") }, { label: "Delete", icon: "trash-outline", tone: "error", onPress: () => setDel(s) }]}
          />
        )}
        header={<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>{FILTERS.map((x) => <Chip key={x.key} label={x.label} selected={f === x.key} onPress={() => setF(x.key)} />)}</View>}
        empty={{ title: "No staff accounts", icon: "people-outline" }}
      />
      <ConfirmModal visible={!!del} title={`Delete ${del?.fullName}?`} message="Their account is removed. This cannot be undone." confirmLabel="Delete" danger loading={remove.isPending} onClose={() => setDel(null)}
        onConfirm={() => del && remove.mutate(del._id, { onSuccess: () => { toast.success("Staff deleted"); setDel(null); }, onError: (e) => toast.error("Couldn't delete", { message: errorMessage(e) }) })} />
    </>
  );
}
