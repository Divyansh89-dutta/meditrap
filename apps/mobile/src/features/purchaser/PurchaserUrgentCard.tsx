import { useRouter } from "expo-router";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useAcceptUrgent } from "@api/hooks/useUrgent";
import type { UrgentRequest } from "@api/types";
import { UrgentCard } from "@features/common/UrgentCard";
import { Button, toast } from "@ui";

/** Urgent request row with a one-tap Accept for open requests. */
export function PurchaserUrgentCard({ r, index }: { r: UrgentRequest; index: number }) {
  const router = useRouter();
  const accept = useAcceptUrgent();
  const open = (id: string) => router.push({ pathname: "/purchaser/urgent/[id]", params: { id } });
  return (
    <View style={{ gap: 8 }}>
      <UrgentCard r={r} index={index} href={open} />
      {r.status === "pending" && (
        <Button
          label="Accept request"
          size="sm"
          leftIcon="checkmark-circle-outline"
          loading={accept.isPending}
          onPress={() => accept.mutate(r._id, { onSuccess: () => { toast.success("Request accepted", { message: "Chat with the pharmacy to coordinate." }); open(r._id); }, onError: (e) => toast.error("Couldn't accept", { message: errorMessage(e) }) })}
        />
      )}
    </View>
  );
}
