import { useRouter } from "expo-router";
import { usePendingVerifications } from "@api/hooks/usePeople";
import { PendingCard } from "@features/admin/PendingCard";
import { ListScreen } from "@features/common/ListScreen";

/** Paid pharmacies and purchasers waiting to be activated. */
export default function MedicalManagement() {
  const router = useRouter();
  const q = usePendingVerifications();
  const items = q.data ?? [];
  return (
    <ListScreen
      title="Verifications"
      subtitle={items.length ? `${items.length} waiting` : undefined}
      onBack={() => router.back()}
      query={{ items, isPending: q.isPending, isError: q.isError, error: q.error, refetch: q.refetch, isRefetching: q.isRefetching, fetchNextPage: () => undefined, hasNextPage: false, isFetchingNextPage: false }}
      keyExtractor={(p) => `${p.model}-${p._id}`}
      renderItem={(p, i) => <PendingCard p={p} index={i} />}
      empty={{ title: "Nothing to verify", message: "When a pharmacy or purchaser pays, they appear here.", icon: "checkmark-done-outline" }}
    />
  );
}
