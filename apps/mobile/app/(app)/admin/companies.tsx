import { useRouter } from "expo-router";
import { useState } from "react";
import { errorMessage } from "@api/errors";
import { useCompanies, useCreateCompany, useDeleteCompany, useUpdateCompany } from "@api/hooks/useCatalog";
import type { Company } from "@api/types";
import { ListScreen } from "@features/common/ListScreen";
import { useDebounce } from "@utils/useDebounce";
import { ConfirmModal, FormSheet, Icon, Input, ListItem, SearchBar, StatusBadge, toast } from "@ui";

export default function Companies() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const list = useCompanies(useDebounce(q, 300));
  const create = useCreateCompany();
  const update = useUpdateCompany();
  const remove = useDeleteCompany();
  const [edit, setEdit] = useState<Company | "new" | null>(null);
  const [del, setDel] = useState<Company | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const open = (c: Company | "new") => { setEdit(c); setName(c === "new" ? "" : c.name); setDescription(c === "new" ? "" : c.description ?? ""); setErr(null); };
  const save = () => {
    if (name.trim().length < 2) return setErr("Enter the company name");
    const cb = { onSuccess: () => { toast.success("Company saved"); setEdit(null); }, onError: (e: unknown) => setErr(errorMessage(e)) };
    const body = { name: name.trim(), description: description.trim() || undefined };
    if (edit === "new") create.mutate(body, cb); else if (edit) update.mutate({ id: edit._id, ...body }, cb);
  };

  return (
    <>
      <ListScreen
        title="Companies"
        subtitle={list.total ? `${list.total} companies` : undefined}
        onBack={() => router.back()}
        query={list}
        keyExtractor={(c) => c._id}
        renderItem={(c) => (
          <ListItem title={c.name} subtitle={c.description} leading={<Icon name="business-outline" size={24} color="primaryText" />} trailing={!c.active ? <StatusBadge status="expired" label="Inactive" /> : undefined} onPress={() => open(c)} chevron
            rightActions={[{ label: "Edit", icon: "create-outline", tone: "primary", onPress: () => open(c) }, { label: "Remove", icon: "trash-outline", tone: "error", onPress: () => setDel(c) }]} />
        )}
        header={<SearchBar value={q} onChangeText={setQ} placeholder="Search companies" />}
        empty={{ title: "No companies yet", message: "Add manufacturers to organise the medicine catalogue.", icon: "business-outline", action: { label: "Add company", onPress: () => open("new") } }}
        fab={{ label: "Add company", actions: [{ label: "Add company", icon: "add", onPress: () => open("new") }] }}
      />
      <FormSheet visible={!!edit} title={edit === "new" ? "Add company" : "Edit company"} onClose={() => setEdit(null)} onSubmit={save} submitting={create.isPending || update.isPending}>
        <Input label="Company name" value={name} onChangeText={(v) => { setName(v); setErr(null); }} error={err} autoCapitalize="words" />
        <Input label="Description (optional)" value={description} onChangeText={setDescription} multiline />
      </FormSheet>
      <ConfirmModal visible={!!del} title={`Remove ${del?.name}?`} message="It is hidden from the catalogue (existing orders are unaffected)." confirmLabel="Remove" danger loading={remove.isPending} onClose={() => setDel(null)}
        onConfirm={() => del && remove.mutate(del._id, { onSuccess: () => { toast.success("Company removed"); setDel(null); }, onError: (e) => toast.error("Couldn't remove", { message: errorMessage(e) }) })} />
    </>
  );
}
