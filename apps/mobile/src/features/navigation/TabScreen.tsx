import { haptic } from "@utils/haptics";
import type { ReactNode } from "react";
import { Platform, RefreshControl, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { useTheme } from "@theme";
import { Header, PullIndicator, TAB_BAR_CLEARANCE, type HeaderProps } from "@ui";

interface Props extends HeaderProps {
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}

/** Standard tab screen: header + scrollable body that clears the floating tab bar. Pull to refresh when `onRefresh` is set. */
export function TabScreen({ children, onRefresh, refreshing = false, ...header }: Props) {
  const t = useTheme();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header {...header} scrollY={scrollY} />
      {onRefresh && <PullIndicator scrollY={scrollY} refreshing={refreshing} />}
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: TAB_BAR_CLEARANCE + t.spacing.xl }}
        showsVerticalScrollIndicator={false}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={() => { haptic.light(); onRefresh(); }} tintColor={Platform.OS === "ios" ? "transparent" : t.colors.primary} colors={[t.colors.primary]} progressBackgroundColor={t.colors.surface} /> : undefined}
      >
        {children}
      </Animated.ScrollView>
    </View>
  );
}
