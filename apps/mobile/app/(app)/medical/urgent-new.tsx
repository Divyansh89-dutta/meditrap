import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { errorMessage } from "@api/errors";
import { useCreateUrgent } from "@api/hooks/useUrgent";
import { ItemsEditor, newItem, type EditorItem } from "@features/common/ItemsEditor";
import { useTheme } from "@theme";
import { Button, Header, Input, toast } from "@ui";

export default function UrgentNew() {
  const t = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<EditorItem[]>([newItem()]);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const create = useCreateUrgent();

  const submit = () => {
    const errs: Record<string, string> = {};
    for (const i of items) if (!i.name.trim()) errs[`${i.id}.name`] = "Enter what you need";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    create.mutate(
      { items: items.map((i) => ({ name: i.name.trim(), quantity: i.qty, description: i.description?.trim() || undefined })), urgencyNote: note.trim() || undefined },
      {
        onSuccess: (r) => { toast.success("Urgent request posted", { message: "Purchasers nearby can accept it now." }); router.replace({ pathname: "/medical/urgent/[id]", params: { id: r._id } }); },
        onError: (e) => toast.error("Couldn't post request", { message: errorMessage(e) }),
      },
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header title="Urgent request" subtitle="A purchaser will fetch it" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <ItemsEditor items={items} onChange={(v) => { setItems(v); setErrors({}); }} errors={errors} withDescription nameLabel="Item" />
        <Input label="How urgent? (optional)" value={note} onChangeText={setNote} multiline maxLength={500} helper="e.g. Patient waiting, needed within 1 hour" />
        <Button label="Post urgent request" size="lg" leftIcon="flash" loading={create.isPending} onPress={submit} />
      </ScrollView>
    </View>
  );
}
