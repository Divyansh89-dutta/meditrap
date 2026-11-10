import { Image } from "expo-image";
import { Modal as RNModal, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { springs } from "@theme";
import { IconButton } from "./IconButton";
import { Text } from "./Text";

const MAX = 5;

/** Pinch to zoom, drag to pan when zoomed, double-tap to toggle 1× ↔ 2.5×. Springs back inside bounds. */
export function ZoomableImage({ uri, label }: { uri: string; label: string }) {
  const { width, height } = useWindowDimensions();
  const scale = useSharedValue(1), saved = useSharedValue(1);
  const x = useSharedValue(0), y = useSharedValue(0), sx = useSharedValue(0), sy = useSharedValue(0);

  const clampTo = () => {
    "worklet";
    const mx = (width * (scale.value - 1)) / 2, my = (height * (scale.value - 1)) / 2;
    x.value = withSpring(Math.max(-mx, Math.min(mx, x.value)), springs.gentle);
    y.value = withSpring(Math.max(-my, Math.min(my, y.value)), springs.gentle);
  };

  const pinch = Gesture.Pinch()
    .onUpdate((e) => { scale.value = Math.max(0.8, Math.min(MAX, saved.value * e.scale)); })
    .onEnd(() => {
      if (scale.value < 1) { scale.value = withSpring(1, springs.gentle); saved.value = 1; x.value = withSpring(0); y.value = withSpring(0); }
      else { saved.value = scale.value; clampTo(); }
    });
  const pan = Gesture.Pan()
    .minPointers(1)
    .onStart(() => { sx.value = x.value; sy.value = y.value; })
    .onUpdate((e) => { if (scale.value > 1) { x.value = sx.value + e.translationX; y.value = sy.value + e.translationY; } })
    .onEnd(() => { if (scale.value > 1) clampTo(); });
  const double = Gesture.Tap().numberOfTaps(2).onEnd(() => {
    const to = scale.value > 1.2 ? 1 : 2.5;
    scale.value = withTiming(to, { duration: 220 }); saved.value = to;
    if (to === 1) { x.value = withTiming(0); y.value = withTiming(0); }
  });

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, double)}>
      <Animated.View style={[{ width, height, alignItems: "center", justifyContent: "center" }, style]}>
        <Image source={{ uri }} style={{ width, height: height * 0.8 }} contentFit="contain" accessibilityLabel={label} />
      </Animated.View>
    </GestureDetector>
  );
}

/** Full-screen viewer with pinch-zoom. */
export function ImageViewer({ uri, label = "Image", onClose }: { uri: string | null; label?: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <RNModal visible={!!uri} animationType="fade" onRequestClose={onClose} statusBarTranslucent transparent>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: "#000" }}>
        {uri && <ZoomableImage uri={uri} label={label} />}
        <View style={{ position: "absolute", top: insets.top + 8, left: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 8 }} pointerEvents="box-none">
          <IconButton icon="close" variant="tonal" accessibilityLabel="Close image" onPress={onClose} style={{ backgroundColor: "rgba(0,0,0,0.55)" }} />
          <Text variant="titleMedium" style={{ color: "#fff", flex: 1 }} numberOfLines={1}>{label}</Text>
        </View>
        <Text variant="bodySmall" align="center" style={{ position: "absolute", bottom: insets.bottom + 16, left: 0, right: 0, color: "rgba(255,255,255,0.7)" }}>Pinch to zoom · double-tap to toggle</Text>
      </GestureHandlerRootView>
    </RNModal>
  );
}
