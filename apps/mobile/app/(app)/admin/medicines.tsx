import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useCompanies, useCreateMedicine, useDeleteMedicine, useMedicines, useUpdateMedicine } from "@api/hooks/useCatalog";
import type { Medicine } from "@api/types";
import { StockistPicker } from "@features/admin/pickers";
import { ListScreen } from "@features/common/ListScreen";
import { useTheme } from "@theme";
import { useDebounce } from "@utils/useDebounce";
import { Chip, ConfirmModal, FormSheet, Icon, Input, ListItem, SearchBar, StatusBadge, Text, toast } from "@ui";

const BLANK = { name: "", genericName: "", manufacturer: "", price: "", category: "", company: "", stockists: [] as string[] };

export default function Medicines() {
  const t = useTheme();
  const router = useRouter();
  const [q, setQ] = useState("");
  const list = useMedicines(useDebounce(q, 300), { includeInactive: true });
  const companies = useCompanies();
  const create = useCreateMedicine();
  const update = useUpdateMedicine();
  const remove = useDeleteMedicine();
  const [edit, setEdit] = useState<Medicine | "new" | null>(null);
  const [del, setDel] = useState<Medicine | null>(null);
  const [f, setF] = useState(BLANK);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof typeof BLANK>(k: K) => (v: (typeof BLANK)[K]) => setF((x) => ({ ...x, [k]: v }));

  const open = (m: Medicine | "new") => {
    setEdit(m); setErr(null);
    setF(m === "new" ? BLANK : { name: m.name, genericName: m.genericName ?? "", manufacturer: m.manufacturer ?? "", price: m.price != null ? String(m.price) : "", category: m.category ?? "", company: m.company ?? "", stockists: m.stockists });
  };
  const save = () => {
    if (f.name.trim().length < 2) return setErr("Enter the medicine name");
    const body = { name: f.name.trim(), genericName: f.genericName.trim() || undefined, manufacturer: f.manufacturer.trim() || undefined, price: f.price.trim() || undefined, category: f.category.trim() || undefined, company: f.company || undefined, stockists: f.stockists };
    const cb = { onSuccess: () => { toast.success("Medicine saved"); setEdit(null); }, onError: (e: unknown) => setErr(errorMessage(e)) };
    if (edit === "new") create.mutate(body, cb); else if (edit) update.mutate({ id: edit._id, ...body }, cb);
  };

  return (
    <>
      <ListScreen
        title="Medicines"
        subtitle={list.total ? `${list.total} in catalogue` : undefined}
        onBack={() => router.back()}
        query={list}
        keyExtractor={(m) => m._id}
        renderItem={(m) => (
          <ListItem title={m.name} subtitle={[m.genericName, m.companyName, m.stockistNames.length ? `${m.stockistNames.length} ${m.stockistNames.length === 1 ? "stockist" : "stockists"}` : "No stockists"].filter(Boolean).join(" · ")} leading={<Icon name="medkit-outline" size={24} color="primaryText" />} trailing={!m.active ? <StatusBadge status="expired" label="Inactive" /> : undefined} onPress={() => open(m)} chevron
            rightActions={[{ label: "Edit", icon: "create-outline", tone: "primary", onPress: () => open(m) }, ...(m.active ? [{ label: "Remove", icon: "trash-outline" as const, tone: "error" as const, onPress: () => setDel(m) }] : [])]} />
        )}
        header={<SearchBar value={q} onChangeText={setQ} placeholder="Search medicines" />}
        empty={{ title: "No medicines found", message: "Add medicines so pharmacies can find and order them.", icon: "medkit-outline", action: { label: "Add medicine", onPress: () => open("new") } }}
        fab={{ label: "Add medicine", actions: [{ label: "Add medicine", icon: "add", onPress: () => open("new") }] }}
      />
      <FormSheet visible={!!edit} title={edit === "new" ? "Add medicine" : "Edit medicine"} onClose={() => setEdit(null)} onSubmit={save} submitting={create.isPending || update.isPending}>
        <Input label="Name" value={f.name} onChangeText={(v) => { set("name")(v); setErr(null); }} error={err} autoCapitalize="words" />
        <Input label="Generic name" value={f.genericName} onChangeText={set("genericName")} />
        <Input label="Manufacturer" value={f.manufacturer} onChangeText={set("manufacturer")} />
        <Input label="Category" value={f.category} onChangeText={set("category")} />
        <Input label="Price (₹)" value={f.price} onChangeText={set("price")} keyboardType="decimal-pad" />
        <View style={{ gap: t.spacing.sm }}>
          <Text variant="labelLarge">Company</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {companies.items.map((c) => <Chip key={c._id} label={c.name} selected={f.company === c._id} onPress={() => set("company")(f.company === c._id ? "" : c._id)} />)}
            {companies.items.length === 0 && <Text variant="bodyMedium" color="textSecondary">Add companies first (Manage → Companies).</Text>}
          </View>
        </View>
        <StockistPicker multiple value={f.stockists} onChange={set("stockists")} label="Stockists that carry it" />
      </FormSheet>
      <ConfirmModal visible={!!del} title={`Remove ${del?.name}?`} message="It is hidden from search and new demands." confirmLabel="Remove" danger loading={remove.isPending} onClose={() => setDel(null)}
        onConfirm={() => del && remove.mutate(del._id, { onSuccess: () => { toast.success("Medicine removed"); setDel(null); }, onError: (e) => toast.error("Couldn't remove", { message: errorMessage(e) }) })} />
    </>
  );
}
