import { LinearGradient } from "expo-linear-gradient";
import LottieView from "lottie-react-native";
import { StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import type { ThemeColors } from "@theme";

/** Web/default hero: gradient with slowly drifting Lottie discs. (iOS/Android use the Skia version in HeroBackground.native.tsx.) */
export function HeroBackground({ colors }: { colors: ThemeColors["gradientHero"] }) {
  const reduced = useReducedMotion();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      {!reduced && <LottieView source={require("../../../assets/lottie/welcome-bg.json")} autoPlay loop style={StyleSheet.absoluteFill} resizeMode="cover" />}
    </View>
  );
}
