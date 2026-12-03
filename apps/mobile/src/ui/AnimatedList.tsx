import { Platform, View } from "react-native";
import { type ReactElement } from "react";
import { FlatList, RefreshControl, type FlatListProps, type ListRenderItemInfo } from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition, useSharedValue } from "react-native-reanimated";
import { staggerDelay, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { PullIndicator } from "./PullIndicator";

export interface AnimatedListProps<T> extends Omit<FlatListProps<T>, "refreshControl" | "renderItem"> {
  renderItem: (info: ListRenderItemInfo<T>) => ReactElement | null;
  /** Pull-to-refresh. Provide both to enable. */
  onRefresh?: () => void;
  refreshing?: boolean;
}

/**
 * FlatList whose rows fade up with a stagger (first 10 only), animate out when removed and
 * slide into place when siblings change. Pull-to-refresh is themed.
 */
export function AnimatedList<T>({ renderItem, onRefresh, refreshing = false, contentContainerStyle, onScroll, ...rest }: AnimatedListProps<T>) {
  const t = useTheme();
  const scrollY = useSharedValue(0);
  const ios = Platform.OS === "ios";
  return (
    <View style={{ flex: 1 }}>
    {onRefresh && <PullIndicator scrollY={scrollY} refreshing={refreshing} />}
    <FlatList
      // Smaller render window than FlatList's default (21 screens): long lists keep far fewer rows mounted. Callers can override.
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={7}
      scrollEventThrottle={16}
      onScroll={(e) => { scrollY.value = e.nativeEvent.contentOffset.y; onScroll?.(e); }}
      {...rest}
      contentContainerStyle={[{ padding: t.spacing.lg, gap: t.spacing.md }, contentContainerStyle]}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={() => { haptic.light(); onRefresh(); }} tintColor={ios ? "transparent" : t.colors.primary} colors={[t.colors.primary]} progressBackgroundColor={t.colors.surface} /> : undefined}
      renderItem={(info) => (
        <Animated.View entering={FadeInDown.delay(staggerDelay(info.index)).springify().damping(18)} exiting={FadeOut.duration(150)} layout={LinearTransition.springify().damping(20)}>
          {renderItem(info)}
        </Animated.View>
      )}
    />
    </View>
  );
}
