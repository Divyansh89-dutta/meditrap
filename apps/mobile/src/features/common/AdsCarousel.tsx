import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useRef, useState } from "react";
import { FlatList, Modal as RNModal, Pressable, useWindowDimensions, View, type ViewToken } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { trackAd, useAds } from "@api/hooks/useAds";
import type { Ad } from "@api/types";
import { useTheme } from "@theme";
import { Icon, IconButton, Text } from "@ui";

function VideoPlayer({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; p.muted = false; p.play(); });
  return <VideoView player={player} style={{ width: "100%", height: "100%" }} contentFit="contain" nativeControls />;
}

/** Full-screen ad viewer (image or video). */
export function AdViewer({ ad, onClose }: { ad: Ad | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <RNModal visible={!!ad} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "#000", justifyContent: "center" }}>
        {ad?.mediaType === "video" ? <VideoPlayer uri={ad.mediaUrl} /> : ad && <Image source={{ uri: ad.mediaUrl }} style={{ width: "100%", height: "100%" }} contentFit="contain" accessibilityLabel={ad.title} />}
        <View style={{ position: "absolute", top: insets.top + 8, left: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <IconButton icon="close" variant="tonal" accessibilityLabel="Close ad" onPress={onClose} style={{ backgroundColor: "rgba(0,0,0,0.5)" }} />
          <View style={{ flex: 1 }}>
            <Text variant="titleMedium" style={{ color: "#fff" }} numberOfLines={1}>{ad?.title}</Text>
            <Text variant="bodySmall" style={{ color: "rgba(255,255,255,0.8)" }}>Sponsored{ad?.stockistName ? ` · ${ad.stockistName}` : ""}</Text>
          </View>
        </View>
      </View>
    </RNModal>
  );
}

/** Auto-advancing, paging strip of active ads. Counts an impression once per ad per mount and a click on open. */
export function AdsCarousel() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const { items } = useAds();
  const [open, setOpen] = useState<Ad | null>(null);
  const list = useRef<FlatList<Ad>>(null);
  const index = useRef(0);
  const seen = useRef(new Set<string>());
  const cardW = width - t.spacing.lg * 2;

  useEffect(() => {
    if (items.length < 2 || open) return;
    const id = setInterval(() => {
      index.current = (index.current + 1) % items.length;
      list.current?.scrollToIndex({ index: index.current, animated: true });
    }, 6000);
    return () => clearInterval(id);
  }, [items.length, open]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken<Ad>[] }) => {
    for (const v of viewableItems) if (v.item && !seen.current.has(v.item._id)) { seen.current.add(v.item._id); trackAd(v.item._id, "impression"); }
    if (viewableItems[0]?.index != null) index.current = viewableItems[0].index;
  }).current;

  if (items.length === 0) return null;
  return (
    <View style={{ gap: t.spacing.md }}>
      <Text variant="labelSmall" color="textSecondary">Sponsored</Text>
      <FlatList
        ref={list}
        horizontal
        pagingEnabled
        data={items}
        keyExtractor={(a) => a._id}
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        getItemLayout={(_, i) => ({ length: cardW + t.spacing.md, offset: (cardW + t.spacing.md) * i, index: i })}
        snapToInterval={cardW + t.spacing.md}
        decelerationRate="fast"
        ItemSeparatorComponent={() => <View style={{ width: t.spacing.md }} />}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={`Sponsored: ${item.title}`} onPress={() => { trackAd(item._id, "click"); setOpen(item); }} style={{ width: cardW, height: 150, borderRadius: t.radius.lg, overflow: "hidden", backgroundColor: t.colors.surfaceMuted }}>
            {item.mediaType === "image" ? <Image source={{ uri: item.mediaUrl }} style={{ flex: 1 }} contentFit="cover" transition={300} /> : <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#0B1120" }}><Icon name="play-circle" size={48} color="#fff" /></View>}
            <LinearGradient colors={["transparent", "rgba(0,0,0,0.65)"]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: t.spacing.md, paddingTop: 28 }}>
              <Text variant="titleMedium" style={{ color: "#fff" }} numberOfLines={1}>{item.title}</Text>
              {item.stockistName && <Text variant="bodySmall" style={{ color: "rgba(255,255,255,0.85)" }}>{item.stockistName}</Text>}
            </LinearGradient>
          </Pressable>
        )}
      />
      <AdViewer ad={open} onClose={() => setOpen(null)} />
    </View>
  );
}
