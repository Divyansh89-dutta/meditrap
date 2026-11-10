import { type ReactElement } from "react";
import { FlatList, RefreshControl, type FlatListProps, type ListRenderItemInfo } from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";
import { staggerDelay, useTheme } from "@theme";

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
export function AnimatedList<T>({ renderItem, onRefresh, refreshing = false, contentContainerStyle, ...rest }: AnimatedListProps<T>) {
  const t = useTheme();
  return (
    <FlatList
      {...rest}
      contentContainerStyle={[{ padding: t.spacing.lg, gap: t.spacing.md }, contentContainerStyle]}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.colors.primary} colors={[t.colors.primary]} progressBackgroundColor={t.colors.surface} /> : undefined}
      renderItem={(info) => (
        <Animated.View entering={FadeInDown.delay(staggerDelay(info.index)).springify().damping(18)} exiting={FadeOut.duration(150)} layout={LinearTransition.springify().damping(20)}>
          {renderItem(info)}
        </Animated.View>
      )}
    />
  );
}
