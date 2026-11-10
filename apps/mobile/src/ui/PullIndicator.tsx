import LottieView from "lottie-react-native";
import { Platform, View } from "react-native";
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { useTheme } from "@theme";
import { Icon } from "./Icon";

interface Props {
  /** Scroll offset (negative while over-scrolled at the top, iOS). */
  scrollY: SharedValue<number>;
  refreshing: boolean;
}

/**
 * Branded pull-to-refresh indicator: the cross grows and turns as you pull, then the brand spinner runs while
 * refreshing. iOS only (Android keeps the platform spinner, which has no over-scroll to drive this).
 */
export function PullIndicator({ scrollY, refreshing }: Props) {
  const t = useTheme();
  const style = useAnimatedStyle(() => {
    const pull = Math.max(0, -scrollY.value);
    return {
      opacity: refreshing ? 1 : interpolate(pull, [8, 60], [0, 1], "clamp"),
      transform: [{ translateY: refreshing ? 14 : interpolate(pull, [0, 90], [-30, 22], "clamp") }, { scale: refreshing ? 1 : interpolate(pull, [0, 80], [0.4, 1], "clamp") }, { rotate: `${refreshing ? 0 : pull * 4}deg` }],
    };
  });
  if (Platform.OS !== "ios") return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, alignItems: "center", zIndex: 5 }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.colors.surfaceElevated, alignItems: "center", justifyContent: "center", ...t.shadows.medium }}>
        {refreshing ? <LottieView source={require("../../assets/lottie/spinner.json")} autoPlay loop style={{ width: 40, height: 40 }} /> : <Icon name="add" size={24} color="primary" />}
      </View>
    </Animated.View>
  );
}
