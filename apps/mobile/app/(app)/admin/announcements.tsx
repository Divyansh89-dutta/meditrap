import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@api/errors";
import { useAnnouncements, useCreateAnnouncement, useDeleteAnnouncement } from "@api/hooks/useAnnouncements";
import type { Announcement, Role } from "@api/types";
import { ROLE_META } from "@features/auth/roles";
import { ListScreen } from "@features/common/ListScreen";
import { useTheme } from "@theme";
import { timeAgo } from "@utils/format";
import { Badge, Card, Chip, ConfirmModal, FormSheet, Input, Text, toast } from "@ui";

const AUDIENCE: Role[] = ["medical_owner", "stockist", "purchaser", "staff"];

export default function AnnouncementsAdmin() {
  const t = useTheme();
  const router = useRouter();
  const list = useAnnouncements();
  const create = useCreateAnnouncement();
  const remove = useDeleteAnnouncement();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [roles, setRoles] = useState<Role[]>(["medical_owner", "stockist", "purchaser"]);
  const [err, setErr] = useState<string | null>(null);
  const [del, setDel] = useState<Announcement | null>(null);

  const reset = () => { setAdding(false); setTitle(""); setMessage(""); setErr(null); };
  const save = () => {
    if (!title.trim() || !message.trim()) return setErr("Add a title and a message");
    if (roles.length === 0) return setErr("Choose who should see it");
    create.mutate({ title: title.trim(), message: message.trim(), targetRoles: roles }, { onSuccess: () => { toast.success("Announcement published"); reset(); }, onError: (e) => setErr(errorMessage(e)) });
  };

  return (
    <>
      <ListScreen
        title="Announcements"
        onBack={() => router.back()}
        query={list}
        keyExtractor={(a) => a._id}
        renderItem={(a, i) => (
          <Card index={i}>
            <Text variant="titleMedium">{a.title}</Text>
            <Text variant="bodyMedium" color="textSecondary" numberOfLines={3} style={{ marginTop: 4 }}>{a.message}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: t.spacing.md, alignItems: "center" }}>
              {a.targetRoles.map((r) => <Badge key={r} label={ROLE_META[r].label} tone="primary" />)}
              <Text variant="bodySmall" color="textSecondary">{timeAgo(a.createdAt)}</Text>
            </View>
            <Chip label="Delete" icon="trash-outline" onPress={() => setDel(a)} />
          </Card>
        )}
        empty={{ title: "No announcements", message: "Share news with pharmacies, stockists and purchasers.", icon: "megaphone-outline", action: { label: "New announcement", onPress: () => setAdding(true) } }}
        fab={{ label: "New announcement", actions: [{ label: "New announcement", icon: "add", onPress: () => setAdding(true) }] }}
      />
      <FormSheet visible={adding} title="New announcement" submitLabel="Publish" submitting={create.isPending} onClose={reset} onSubmit={save}>
        <Input label="Title" value={title} onChangeText={(v) => { setTitle(v); setErr(null); }} maxLength={200} />
        <Input label="Message" value={message} onChangeText={(v) => { setMessage(v); setErr(null); }} multiline maxLength={1000} error={err} />
        <Text variant="labelLarge">Who sees it</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {AUDIENCE.map((r) => <Chip key={r} label={ROLE_META[r].label} selected={roles.includes(r)} onPress={() => setRoles((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]))} />)}
        </View>
      </FormSheet>
      <ConfirmModal visible={!!del} title="Delete announcement?" message="It disappears for everyone." confirmLabel="Delete" danger loading={remove.isPending} onClose={() => setDel(null)}
        onConfirm={() => del && remove.mutate(del._id, { onSuccess: () => { toast.success("Announcement deleted"); setDel(null); }, onError: (e) => toast.error("Couldn't delete", { message: errorMessage(e) }) })} />
    </>
  );
}
