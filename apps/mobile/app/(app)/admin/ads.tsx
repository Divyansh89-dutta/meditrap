import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { errorMessage } from "@api/errors";
import { useAds, useCreateAd, useDeleteAd, useUpdateAd } from "@api/hooks/useAds";
import type { PickedImage } from "@api/form";
import type { Ad } from "@api/types";
import { StockistPicker } from "@features/admin/pickers";
import { ListScreen } from "@features/common/ListScreen";
import { AdViewer } from "@features/common/AdsCarousel";
import { useTheme } from "@theme";
import { Badge, Button, Card, ConfirmModal, FormSheet, Icon, Input, Text, toast } from "@ui";

const MAX_VIDEO = 50 * 1024 * 1024, MAX_IMAGE = 5 * 1024 * 1024;

export default function AdsAdmin() {
  const t = useTheme();
  const router = useRouter();
  const list = useAds();
  const create = useCreateAd();
  const update = useUpdateAd();
  const remove = useDeleteAd();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [stockist, setStockist] = useState<string[]>([]);
  const [media, setMedia] = useState<(PickedImage & { video: boolean }) | null>(null);
  const [expires, setExpires] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [del, setDel] = useState<Ad | null>(null);
  const [view, setView] = useState<Ad | null>(null);

  const pick = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast.error("Photos permission needed");
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], quality: 0.8, videoMaxDuration: 30 });
    const a = r.canceled ? null : r.assets[0];
    if (!a) return;
    const video = a.type === "video";
    if (a.fileSize && a.fileSize > (video ? MAX_VIDEO : MAX_IMAGE)) return toast.error(video ? "Video over 50 MB" : "Image over 5 MB");
    setMedia({ uri: a.uri, name: a.fileName ?? (video ? "ad.mp4" : "ad.jpg"), type: a.mimeType ?? (video ? "video/mp4" : "image/jpeg"), size: a.fileSize, video });
  };
  const reset = () => { setAdding(false); setTitle(""); setStockist([]); setMedia(null); setExpires(""); setErr(null); };
  const save = () => {
    if (!title.trim()) return setErr("Enter a title");
    if (!stockist[0]) return setErr("Choose the stockist this ad is for");
    if (!media) return setErr("Add an image or video");
    const iso = expires.trim() ? new Date(`${expires.trim()}T23:59:59`).toISOString() : undefined;
    if (expires.trim() && Number.isNaN(Date.parse(expires.trim()))) return setErr("Use the date format YYYY-MM-DD");
    create.mutate({ title: title.trim(), stockistId: stockist[0], expiresAt: iso, media }, { onSuccess: () => { toast.success("Ad published"); reset(); }, onError: (e) => setErr(errorMessage(e)) });
  };

  return (
    <>
      <ListScreen
        title="Ads"
        subtitle={list.total ? `${list.total} ads` : undefined}
        onBack={() => router.back()}
        query={list}
        keyExtractor={(a) => a._id}
        renderItem={(a, i) => (
          <Card index={i}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Preview ${a.title}`} onPress={() => setView(a)} style={{ flexDirection: "row", gap: t.spacing.md, alignItems: "center" }}>
              <View style={{ width: 72, height: 72, borderRadius: t.radius.md, overflow: "hidden", backgroundColor: t.colors.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
                {a.mediaType === "image" ? <Image source={{ uri: a.mediaUrl }} style={{ width: 72, height: 72 }} contentFit="cover" /> : <Icon name="play-circle" size={32} color="primaryText" />}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="titleMedium" numberOfLines={1}>{a.title}</Text>
                <Text variant="bodySmall" color="textSecondary">{a.stockistName ?? "Stockist"} · {a.impressionCount} views · {a.clickCount} clicks</Text>
                <Badge label={a.isActive ? "Live" : "Paused"} tone={a.isActive ? "success" : "neutral"} dot={a.isActive} />
              </View>
            </Pressable>
            <View style={{ flexDirection: "row", gap: t.spacing.sm, marginTop: t.spacing.md }}>
              <View style={{ flex: 1 }}><Button label={a.isActive ? "Pause" : "Resume"} size="sm" variant="secondary" onPress={() => update.mutate({ id: a._id, isActive: !a.isActive }, { onError: (e) => toast.error("Couldn't update", { message: errorMessage(e) }) })} /></View>
              <View style={{ flex: 1 }}><Button label="Delete" size="sm" variant="outline" leftIcon="trash-outline" onPress={() => setDel(a)} /></View>
            </View>
          </Card>
        )}
        empty={{ title: "No ads yet", message: "Promote a stockist with an image or short video.", icon: "images-outline", action: { label: "New ad", onPress: () => setAdding(true) } }}
        fab={{ label: "New ad", actions: [{ label: "New ad", icon: "add", onPress: () => setAdding(true) }] }}
      />
      <FormSheet visible={adding} title="New ad" submitLabel="Publish ad" submitting={create.isPending} onClose={reset} onSubmit={save}>
        <Input label="Title" value={title} onChangeText={(v) => { setTitle(v); setErr(null); }} error={err} />
        <StockistPicker value={stockist} onChange={setStockist} label="Stockist" />
        <View style={{ gap: t.spacing.sm }}>
          <Text variant="labelLarge">Media</Text>
          {media ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: t.spacing.md }}>
              {media.video ? <View style={{ width: 80, height: 80, borderRadius: t.radius.md, backgroundColor: t.colors.surfaceMuted, alignItems: "center", justifyContent: "center" }}><Icon name="videocam" size={28} color="primaryText" /></View> : <Image source={{ uri: media.uri }} style={{ width: 80, height: 80, borderRadius: t.radius.md }} />}
              <Text variant="bodyMedium" style={{ flex: 1 }} numberOfLines={1}>{media.name}</Text>
              <Button label="Change" size="sm" variant="ghost" fullWidth={false} onPress={pick} />
            </View>
          ) : <Button label={Platform.OS === "web" ? "Choose file" : "Choose image or video"} leftIcon="images-outline" variant="outline" onPress={pick} />}
        </View>
        <Input label="Ends on (optional, YYYY-MM-DD)" value={expires} onChangeText={setExpires} autoCapitalize="none" />
      </FormSheet>
      <ConfirmModal visible={!!del} title={`Delete "${del?.title}"?`} message="The ad and its media are removed." confirmLabel="Delete" danger loading={remove.isPending} onClose={() => setDel(null)}
        onConfirm={() => del && remove.mutate(del._id, { onSuccess: () => { toast.success("Ad deleted"); setDel(null); }, onError: (e) => toast.error("Couldn't delete", { message: errorMessage(e) }) })} />
      <AdViewer ad={view} onClose={() => setView(null)} />
    </>
  );
}
