import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useCreateStockist, useStockistDecision, useStockists } from "@api/hooks/usePeople";
import type { StockistRecord } from "@api/types";
import { ListScreen } from "@features/common/ListScreen";
import { useDebounce } from "@utils/useDebounce";
import { Avatar, Chip, FormSheet, Input, ListItem, SearchBar, StatusBadge, toast } from "@ui";

const FILTERS = [{ key: "", label: "All" }, { key: "processing", label: "To approve" }, { key: "approved", label: "Approved" }, { key: "declined", label: "Declined" }];
const EMPTY = { name: "", contactPerson: "", phone: "", email: "", password: "", licenseNumber: "", city: "", state: "" };

export default function AdminStockists() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [f, setF] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const list = useStockists({ search: useDebounce(q, 300), status: f });
  const decide = useStockistDecision();
  const create = useCreateStockist();
  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((x) => ({ ...x, [k]: v }));

  const act = (s: StockistRecord, verb: "approve" | "decline") =>
    decide.mutate({ id: s._id, verb }, { onSuccess: () => toast.success(verb === "approve" ? `${s.name} approved` : `${s.name} declined`), onError: (e) => toast.error("Couldn't update", { message: errorMessage(e) }) });
  const submit = () =>
    create.mutate({ ...form, name: form.name.trim(), email: form.email.trim() }, {
      onSuccess: () => { toast.success("Stockist created", { message: "They can sign in right away." }); setAdding(false); setForm(EMPTY); },
      onError: (e) => toast.error("Couldn't create stockist", { message: errorMessage(e) }),
    });

  return (
    <>
      <ListScreen
        title="Stockists"
        subtitle={list.total ? `${list.total} stockists` : undefined}
        inTabs
        query={list}
        keyExtractor={(s) => s._id}
        renderItem={(s) => (
          <ListItem
            title={s.name}
            subtitle={[s.contactPerson, s.address?.city].filter(Boolean).join(" · ") || s.email}
            leading={<Avatar name={s.name} size={44} />}
            trailing={s.status ? <StatusBadge status={s.status} /> : undefined}
            onPress={() => router.push({ pathname: "/admin/review/[model]/[id]", params: { model: "stockist", id: s._id, name: s.name, email: s.email ?? "" } })}
            rightActions={[{ label: "Approve", icon: "checkmark", tone: "success", onPress: () => act(s, "approve") }, { label: "Decline", icon: "close", tone: "error", onPress: () => act(s, "decline") }]}
          />
        )}
        header={<><SearchBar value={q} onChangeText={setQ} placeholder="Search stockists" /><View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>{FILTERS.map((x) => <Chip key={x.key} label={x.label} selected={f === x.key} onPress={() => setF(x.key)} />)}</View></>}
        empty={{ title: "No stockists found", icon: "cube-outline" }}
        fab={{ label: "Add stockist", actions: [{ label: "Add stockist", icon: "add", onPress: () => setAdding(true) }] }}
      />
      <FormSheet visible={adding} title="Add stockist" submitLabel="Create stockist" submitting={create.isPending} onClose={() => setAdding(false)} onSubmit={submit}>
        <Input label="Business name" value={form.name} onChangeText={set("name")} />
        <Input label="Contact person" value={form.contactPerson} onChangeText={set("contactPerson")} />
        <Input label="Phone" value={form.phone} onChangeText={set("phone")} keyboardType="phone-pad" />
        <Input label="Email" value={form.email} onChangeText={set("email")} keyboardType="email-address" autoCapitalize="none" />
        <Input label="Temporary password" value={form.password} onChangeText={set("password")} secureTextEntry helper="Share it securely; they can reset it from sign-in." />
        <Input label="Licence number" value={form.licenseNumber} onChangeText={set("licenseNumber")} autoCapitalize="characters" />
        <Input label="City" value={form.city} onChangeText={set("city")} />
        <Input label="State" value={form.state} onChangeText={set("state")} />
      </FormSheet>
    </>
  );
}
