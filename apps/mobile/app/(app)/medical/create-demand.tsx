import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { errorMessage } from "@api/errors";
import { useCreateDemand } from "@api/hooks/useDemands";
import { ItemsEditor, newItem, type EditorItem } from "@features/common/ItemsEditor";
import { useTheme } from "@theme";
import { Button, ConfirmModal, Header, Input, Text, toast } from "@ui";

export default function CreateDemand() {
  const t = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ lines?: string }>();
  const [items, setItems] = useState<EditorItem[]>(() => {
    try {
      const prefill = params.lines ? (JSON.parse(params.lines) as { name: string; qty: number }[]) : [];
      const rows = prefill.filter((l) => typeof l.name === "string").slice(0, 50).map((l) => ({ ...newItem(), name: l.name, qty: Math.max(1, Number(l.qty) || 1) }));
      return rows.length ? rows : [newItem()];
    } catch {
      return [newItem()]; // malformed deep link: start blank
    }
  });
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const create = useCreateDemand();

  const review = () => {
    const errs: Record<string, string> = {};
    for (const i of items) if (!i.name.trim()) errs[`${i.id}.name`] = "Enter a medicine name";
    setErrors(errs);
    if (Object.keys(errs).length === 0) setConfirm(true);
  };

  const send = () =>
    create.mutate(
      { lines: items.map((i) => ({ name: i.name.trim(), qty: i.qty })), note: note.trim() || undefined },
      {
        onSuccess: (r) => {
          setConfirm(false);
          const { suppliersInvolved, unfulfilledItems } = r.data;
          toast.success(suppliersInvolved ? `Sent to ${suppliersInvolved} ${suppliersInvolved === 1 ? "stockist" : "stockists"}` : "Demand saved", { message: unfulfilledItems.length ? `${unfulfilledItems.length} item(s) had no matching stockist yet.` : undefined });
          router.replace({ pathname: "/medical/demand/[id]", params: { id: r.data.demand._id } });
        },
        onError: (e) => { setConfirm(false); toast.error("Couldn't send demand", { message: errorMessage(e) }); },
      },
    );

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header title="New demand" subtitle="List what you need" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <ItemsEditor items={items} onChange={(v) => { setItems(v); setErrors({}); }} errors={errors} autocomplete />
        <Input label="Note for stockists (optional)" value={note} onChangeText={setNote} multiline maxLength={500} />
        <Button label={`Review & send (${items.length})`} size="lg" leftIcon="paper-plane-outline" onPress={review} />
      </ScrollView>
      <ConfirmModal
        visible={confirm}
        title="Send this demand?"
        message={`${items.length} ${items.length === 1 ? "item" : "items"} will go to every stockist that carries them.`}
        confirmLabel="Send demand"
        loading={create.isPending}
        onClose={() => setConfirm(false)}
        onConfirm={send}
      />
      <Text variant="bodySmall" color="textSecondary" align="center" style={{ paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.lg }}>Tip: pick a suggestion for the best match.</Text>
    </View>
  );
}
