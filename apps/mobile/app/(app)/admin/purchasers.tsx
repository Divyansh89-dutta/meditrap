import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useDeletePurchaser, usePurchaserDecision, usePurchasers } from "@api/hooks/usePeople";
import type { PurchaserRecord } from "@api/types";
import { ListScreen } from "@features/common/ListScreen";
import { Avatar, Chip, ConfirmModal, ListItem, StatusBadge, toast } from "@ui";

const FILTERS = [{ key: "", label: "All" }, { key: "pending_admin_verification", label: "To verify" }, { key: "active", label: "Active" }, { key: "rejected", label: "Rejected" }];

export default function Purchasers() {
  const router = useRouter();
  const [f, setF] = useState("");
  const [del, setDel] = useState<PurchaserRecord | null>(null);
  const list = usePurchasers(f);
  const decide = usePurchaserDecision();
  const remove = useDeletePurchaser();
  const act = (p: PurchaserRecord, verb: "approve" | "decline") =>
    decide.mutate({ id: p._id, verb }, { onSuccess: () => toast.success(verb === "approve" ? `${p.fullName} approved` : `${p.fullName} rejected`), onError: (e) => toast.error("Couldn't update", { message: errorMessage(e) }) });

  return (
    <>
      <ListScreen
        title="Purchasers"
        subtitle={list.total ? `${list.total} accounts` : undefined}
        onBack={() => router.back()}
        query={list}
        keyExtractor={(p) => p._id}
        renderItem={(p) => (
          <ListItem
            title={p.fullName}
            subtitle={[p.email, p.contactNo].filter(Boolean).join(" · ")}
            leading={<Avatar name={p.fullName} size={44} />}
            trailing={p.accountStatus ? <StatusBadge status={p.accountStatus} /> : undefined}
            onPress={() => router.push({ pathname: "/admin/review/[model]/[id]", params: { model: "purchaser", id: p._id, name: p.fullName, email: p.email ?? "" } })}
            rightActions={[{ label: "Approve", icon: "checkmark", tone: "success", onPress: () => act(p, "approve") }, { label: "Reject", icon: "close", tone: "primary", onPress: () => act(p, "decline") }, { label: "Delete", icon: "trash-outline", tone: "error", onPress: () => setDel(p) }]}
          />
        )}
        header={<View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>{FILTERS.map((x) => <Chip key={x.key} label={x.label} selected={f === x.key} onPress={() => setF(x.key)} />)}</View>}
        empty={{ title: "No purchasers", icon: "bag-handle-outline" }}
      />
      <ConfirmModal visible={!!del} title={`Delete ${del?.fullName}?`} message="Their account and sign-in are removed. This cannot be undone." confirmLabel="Delete" danger loading={remove.isPending} onClose={() => setDel(null)}
        onConfirm={() => del && remove.mutate(del._id, { onSuccess: () => { toast.success("Purchaser deleted"); setDel(null); }, onError: (e) => toast.error("Couldn't delete", { message: errorMessage(e) }) })} />
    </>
  );
}
