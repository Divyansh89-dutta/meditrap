import { useRouter } from "expo-router";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useApproveVerification } from "@api/hooks/usePeople";
import type { PendingVerification } from "@api/types";
import { useTheme } from "@theme";
import { formatINR, fmtDate, humanize } from "@utils/format";
import { Button, Card, Icon, Text, toast } from "@ui";

/** A paid account waiting for activation: review documents, approve or reject. */
export function PendingCard({ p, index }: { p: PendingVerification; index: number }) {
  const t = useTheme();
  const router = useRouter();
  const act = useApproveVerification();
  const name = p.medicalName ?? p.fullName ?? p.email;
  const decide = (verb: "approve" | "decline") =>
    act.mutate({ id: p._id, model: p.model, verb }, { onSuccess: () => toast.success(verb === "approve" ? `${name} activated` : `${name} rejected`), onError: (e) => toast.error("Couldn't update", { message: errorMessage(e) }) });

  return (
    <Card index={index}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }}>
        <View style={{ width: 44, height: 44, borderRadius: t.radius.md, backgroundColor: t.colors.glass, alignItems: "center", justifyContent: "center" }}><Icon name={p.model === "user" ? "storefront-outline" : "bag-handle-outline"} size={22} color="primaryText" /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="titleMedium" numberOfLines={1}>{name}</Text>
          <Text variant="bodySmall" color="textSecondary" numberOfLines={1}>{p.email}</Text>
          <Text variant="bodySmall" color="textSecondary">{p.subscriptionPlan ? humanize(p.subscriptionPlan) : "Plan"}{p.planAmount ? ` · ${formatINR(p.planAmount)}` : ""}{p.paidAt ? ` · paid ${fmtDate(p.paidAt)}` : ""}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: t.spacing.sm, marginTop: t.spacing.md, flexWrap: "wrap" }}>
        <View style={{ flexGrow: 1, flexBasis: 100 }}><Button label="Review" size="sm" variant="secondary" leftIcon="eye-outline" onPress={() => router.push({ pathname: "/admin/review/[model]/[id]", params: { model: p.model, id: p._id, name, email: p.email } })} /></View>
        <View style={{ flexGrow: 1, flexBasis: 100 }}><Button label="Approve" size="sm" leftIcon="checkmark" loading={act.isPending && act.variables?.verb === "approve"} onPress={() => decide("approve")} /></View>
        <View style={{ flexGrow: 1, flexBasis: 100 }}><Button label="Reject" size="sm" variant="outline" onPress={() => decide("decline")} /></View>
      </View>
    </Card>
  );
}
