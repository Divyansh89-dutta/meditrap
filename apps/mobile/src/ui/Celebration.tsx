import LottieView from "lottie-react-native";
import { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { haptic } from "@utils/haptics";

interface Props {
  /** Change to a new truthy value (e.g. a counter) to replay. */
  play: boolean;
  onFinish?: () => void;
}

/** One-shot confetti burst over everything, with a success haptic. Skipped under reduce-motion (haptic still fires). */
export function Celebration({ play, onFinish }: Props) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!play) return;
    haptic.success();
    if (reduced) onFinish?.();
  }, [play, reduced, onFinish]);
  if (!play || reduced) return null;
  const size = Math.min(width * 1.4, 560);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", zIndex: 2000 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LottieView source={require("../../assets/lottie/confetti.json")} autoPlay loop={false} onAnimationFinish={() => onFinish?.()} style={{ width: size, height: size }} />
    </View>
  );
}
