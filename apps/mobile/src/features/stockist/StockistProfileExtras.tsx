import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useUpdateStockist } from "@api/hooks/usePeople";
import { useAuthStore } from "@store/authStore";
import { useTheme } from "@theme";
import { Button, Card, Chip, FormSheet, Input, Text, toast } from "@ui";

/** Stockist-only profile sections: contact details, the medicines they carry, and company affiliations. */
export function StockistProfileExtras() {
  const t = useTheme();
  const user = useAuthStore((s) => s.user)!;
  const update = useUpdateStockist();
  const [sheet, setSheet] = useState<"details" | "medicines" | null>(null);

  const [form, setForm] = useState({ contactPerson: "", phone: "", street: "", city: "", state: "", pincode: "" });
  const [meds, setMeds] = useState<string[]>([]);
  const [draft, setDraft] = useState("");

  const openDetails = () => {
    setForm({ contactPerson: user.contactPerson ?? "", phone: user.phone ?? "", street: user.address?.street ?? "", city: user.address?.city ?? "", state: user.address?.state ?? "", pincode: user.address?.pincode ?? "" });
    setSheet("details");
  };
  const openMeds = () => { setMeds(user.medicines ?? []); setDraft(""); setSheet("medicines"); };
  const done = (msg: string) => ({ onSuccess: () => { toast.success(msg); setSheet(null); }, onError: (e: unknown) => toast.error("Couldn't save", { message: errorMessage(e) }) });

  const addMed = () => {
    const v = draft.trim();
    if (v && !meds.some((m) => m.toLowerCase() === v.toLowerCase())) setMeds([...meds, v]);
    setDraft("");
  };
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <>
      <Card variant="glass">
        <View style={{ gap: 4 }}>
          <Text variant="labelSmall" color="primaryText">Business details</Text>
          <Text variant="bodyLarge">{user.phone ?? "No phone"}{user.contactPerson ? ` · ${user.contactPerson}` : ""}</Text>
          <Text variant="bodyMedium" color="textSecondary">{[user.address?.street, user.address?.city, user.address?.state].filter(Boolean).join(", ") || "No address yet"}</Text>
        </View>
        <Button label="Edit details" size="sm" variant="secondary" leftIcon="create-outline" onPress={openDetails} style={{ marginTop: t.spacing.md }} />
      </Card>

      <Card>
        <Text variant="labelSmall" color="textSecondary">Medicines you carry</Text>
        <Text variant="bodyMedium" color="textSecondary" style={{ marginTop: 4 }}>Demands are matched to this list.</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: t.spacing.md }}>
          {(user.medicines ?? []).slice(0, 12).map((m) => <Chip key={m} label={m} />)}
          {(user.medicines?.length ?? 0) > 12 && <Text variant="bodyMedium" color="textSecondary">+{user.medicines!.length - 12} more</Text>}
          {(user.medicines?.length ?? 0) === 0 && <Text variant="bodyMedium" color="warningText">None added yet, so you will not receive demands.</Text>}
        </View>
        <Button label="Manage medicines" size="sm" variant="secondary" leftIcon="medkit-outline" onPress={openMeds} style={{ marginTop: t.spacing.md }} />
      </Card>

      {(user.companyNames?.length ?? 0) > 0 && (
        <Card>
          <Text variant="labelSmall" color="textSecondary">Company affiliations</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: t.spacing.md }}>{user.companyNames!.map((c) => <Chip key={c} label={c} />)}</View>
        </Card>
      )}

      <FormSheet visible={sheet === "details"} title="Business details" onClose={() => setSheet(null)} submitting={update.isPending} onSubmit={() => update.mutate({ id: user._id, contactPerson: form.contactPerson.trim(), phone: form.phone.trim(), address: { street: form.street.trim(), city: form.city.trim(), state: form.state.trim(), pincode: form.pincode.trim() } }, done("Details saved"))}>
        <Input label="Contact person" value={form.contactPerson} onChangeText={set("contactPerson")} />
        <Input label="Phone" value={form.phone} onChangeText={set("phone")} keyboardType="phone-pad" />
        <Input label="Street" value={form.street} onChangeText={set("street")} />
        <Input label="City" value={form.city} onChangeText={set("city")} />
        <Input label="State" value={form.state} onChangeText={set("state")} />
        <Input label="Pincode" value={form.pincode} onChangeText={set("pincode")} keyboardType="number-pad" />
      </FormSheet>

      <FormSheet visible={sheet === "medicines"} title="Medicines you carry" onClose={() => setSheet(null)} submitting={update.isPending} onSubmit={() => update.mutate({ id: user._id, medicines: meds }, done("Medicines saved"))}>
        <Input label="Add a medicine" value={draft} onChangeText={setDraft} onSubmitEditing={addMed} returnKeyType="done" autoCapitalize="words" />
        <Button label="Add" leftIcon="add" size="sm" variant="outline" fullWidth={false} onPress={addMed} disabled={!draft.trim()} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {meds.map((m) => <Chip key={m} label={`${m}  ✕`} selected onPress={() => setMeds(meds.filter((x) => x !== m))} />)}
        </View>
        <Text variant="bodySmall" color="textSecondary">Tap a medicine to remove it. {meds.length} listed.</Text>
      </FormSheet>
    </>
  );
}
