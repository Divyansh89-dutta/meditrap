import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { errorMessage } from "@api/errors";
import { useSupplierStatus } from "@api/hooks/useDemands";
import type { SupplierDemand } from "@api/types";
import { useTheme } from "@theme";
import { timeAgo } from "@utils/format";
import { Button, Card, Icon, StatusBadge, Text, toast } from "@ui";

type Next = { label: string; status: "accepted" | "rejected" | "dispatched" | "completed"; variant?: "primary" | "outline" | "danger"; icon: "checkmark" | "close" | "bicycle" | "checkmark-done" };
const ACTIONS: Partial<Record<SupplierDemand["status"], Next[]>> = {
  sent: [{ label: "Accept", status: "accepted", icon: "checkmark" }, { label: "Decline", status: "rejected", variant: "outline", icon: "close" }],
  pending: [{ label: "Accept", status: "accepted", icon: "checkmark" }, { label: "Decline", status: "rejected", variant: "outline", icon: "close" }],
  accepted: [{ label: "Mark dispatched", status: "dispatched", icon: "bicycle" }],
  dispatched: [{ label: "Mark completed", status: "completed", icon: "checkmark-done" }],
};

export const orig = (s: SupplierDemand) => (typeof s.originalDemandId === "string" ? { _id: s.originalDemandId } : s.originalDemandId) as { _id: string; purchaserName?: string; note?: string; createdAt?: string };

/** A demand slice in the stockist's inbox. Tap to expand the items; actions move it through the workflow. */
export function InboxCard({ s, index }: { s: SupplierDemand; index: number }) {
  const t = useTheme();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const change = useSupplierStatus();
  const o = orig(s);
  const actions = ACTIONS[s.status] ?? [];

  const go = (status: Next["status"]) =>
    change.mutate({ id: s._id, status }, { onSuccess: () => toast.success(status === "rejected" ? "Demand declined" : `Marked ${status}`), onError: (e) => toast.error("Couldn't update", { message: errorMessage(e) }) });

  return (
    <Card index={index}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${o.purchaserName ?? "Pharmacy"}, ${s.items.length} items, ${s.status}. ${open ? "Collapse" : "Expand"}`} onPress={() => setOpen((v) => !v)} style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }}>
        <View style={{ width: 44, height: 44, borderRadius: t.radius.md, backgroundColor: t.colors.glass, alignItems: "center", justifyContent: "center" }}><Icon name="storefront-outline" size={22} color="primaryText" /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="titleMedium" numberOfLines={1}>{o.purchaserName ?? "Pharmacy"}</Text>
          <Text variant="bodySmall" color="textSecondary">{s.items.length} {s.items.length === 1 ? "item" : "items"} · {timeAgo(s.createdAt)}</Text>
        </View>
        <StatusBadge status={s.status} />
        <Icon name={open ? "chevron-up" : "chevron-down"} size={18} color="textSecondary" />
      </Pressable>
      {open && (
        <Animated.View entering={FadeIn} layout={LinearTransition} style={{ marginTop: t.spacing.md, gap: t.spacing.sm }}>
          {s.items.map((i, n) => (
            <View key={n} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: n < s.items.length - 1 ? 1 : 0, borderBottomColor: t.colors.border }}>
              <Text variant="bodyLarge" style={{ flex: 1 }}>{i.name}</Text><Text variant="titleMedium">× {i.qty}</Text>
            </View>
          ))}
          {o.note && <Text variant="bodyMedium" color="textSecondary">Note: {o.note}</Text>}
        </Animated.View>
      )}
      <View style={{ flexDirection: "row", gap: t.spacing.sm, marginTop: t.spacing.md, flexWrap: "wrap" }}>
        {actions.map((a) => <View key={a.status} style={{ flexGrow: 1, flexBasis: 120 }}><Button label={a.label} size="sm" leftIcon={a.icon} variant={a.variant ?? "primary"} loading={change.isPending && change.variables?.status === a.status} onPress={() => go(a.status)} /></View>)}
        <View style={{ flexGrow: 1, flexBasis: 120 }}><Button label="Chat" size="sm" variant="secondary" leftIcon="chatbubble-outline" onPress={() => router.push({ pathname: "/stockist/order/[id]", params: { id: o._id } })} /></View>
      </View>
    </Card>
  );
}
