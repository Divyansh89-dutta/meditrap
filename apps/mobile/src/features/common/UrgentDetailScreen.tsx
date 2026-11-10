import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { errorMessage } from "@api/errors";
import { useAcceptUrgent, useCancelUrgent, useCompleteUrgent, useUrgent } from "@api/hooks/useUrgent";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { fmtDateTime } from "@utils/format";
import { Button, Card, ConfirmModal, EmptyState, Header, Skeleton, StatusBadge, Text, toast } from "@ui";
import { ChatView } from "./ChatView";

/** One urgent request: items, status, role-appropriate actions, and the chat once it is accepted. Used by pharmacy and purchaser. */
export default function UrgentDetailScreen() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const role = useAuthStore((s) => s.role);
  const q = useUrgent(id!);
  const accept = useAcceptUrgent();
  const complete = useCompleteUrgent();
  const cancel = useCancelUrgent();
  const [confirm, setConfirm] = useState<"cancel" | "complete" | null>(null);
  const r = q.data;

  const run = (m: typeof accept, msg: string) => m.mutate(id!, { onSuccess: () => { toast.success(msg); setConfirm(null); }, onError: (e) => toast.error("Couldn't update", { message: errorMessage(e) }) });

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header title="Urgent request" subtitle={r ? `Posted ${fmtDateTime(r.createdAt)}` : undefined} onBack={() => router.back()} />
      {q.isPending ? <View style={{ padding: t.spacing.lg, gap: 12 }}><Skeleton height={120} radius={16} /><Skeleton height={60} radius={16} /></View>
        : q.isError || !r ? <EmptyState title="Request unavailable" message={q.isError ? errorMessage(q.error) : "It may have been taken or removed."} fallbackIcon="alert-circle-outline" action={{ label: "Go back", onPress: () => router.back() }} />
        : (
          <>
            <ScrollView style={{ flexGrow: 0, maxHeight: "48%" }} contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.md }}>
              <Card>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text variant="titleMedium">{r.createdByName ?? "Pharmacy"}</Text>
                  <StatusBadge status={r.status} />
                </View>
                {r.urgencyNote && <Text variant="bodyMedium" color="textSecondary" style={{ marginTop: 4 }}>“{r.urgencyNote}”</Text>}
                <View style={{ marginTop: t.spacing.md, gap: 6 }}>
                  {r.items.map((i, n) => (
                    <View key={n} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                      <View style={{ flex: 1 }}><Text variant="bodyLarge">{i.name}</Text>{i.description && <Text variant="bodySmall" color="textSecondary">{i.description}</Text>}</View>
                      <Text variant="titleMedium">× {i.quantity}</Text>
                    </View>
                  ))}
                </View>
                {r.acceptedByName && <Text variant="bodySmall" color="textSecondary" style={{ marginTop: t.spacing.md }}>Accepted by {r.acceptedByName} · {fmtDateTime(r.acceptedAt)}</Text>}
              </Card>
              {role === "purchaser" && r.status === "pending" && <Button label="Accept this request" leftIcon="checkmark-circle-outline" loading={accept.isPending} onPress={() => run(accept, "Request accepted")} />}
              {r.status === "accepted" && <Button label="Mark completed" variant="secondary" leftIcon="checkmark-done" onPress={() => setConfirm("complete")} />}
              {role === "medical_owner" && (r.status === "pending" || r.status === "accepted") && <Button label="Cancel request" variant="ghost" onPress={() => setConfirm("cancel")} />}
            </ScrollView>
            <View style={{ flex: 1, borderTopWidth: 1, borderTopColor: t.colors.border }}>
              <ChatView scope={{ kind: "urgent", id: id! }} enabled={r.status !== "pending"} readOnlyReason={r.status === "pending" ? "Chat opens once a purchaser accepts." : r.status !== "accepted" ? "This request is closed." : undefined} />
            </View>
          </>
        )}
      <ConfirmModal visible={confirm === "cancel"} title="Cancel this request?" message="Purchasers will no longer see it." confirmLabel="Cancel request" danger loading={cancel.isPending} onClose={() => setConfirm(null)} onConfirm={() => run(cancel, "Request cancelled")} />
      <ConfirmModal visible={confirm === "complete"} title="Mark as completed?" message="This closes the chat." confirmLabel="Complete" loading={complete.isPending} onClose={() => setConfirm(null)} onConfirm={() => run(complete, "Marked completed")} />
    </View>
  );
}
