import type { ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";
import { errorMessage } from "@api/errors";
import { useTheme } from "@theme";
import { AnimatedList, EmptyState, ErrorState, Fab, Header, SkeletonRow, TAB_BAR_CLEARANCE, type FabAction, type IconName } from "@ui";

interface ListQuery<T> {
  items: T[];
  isPending: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
  isRefetching: boolean;
  fetchNextPage: () => unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
}

interface Props<T> {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  query: ListQuery<T>;
  renderItem: (item: T, index: number) => ReactNode;
  keyExtractor: (item: T) => string;
  empty: { title: string; message?: string; icon?: IconName; action?: { label: string; onPress: () => void } };
  /** Filters/search shown above the list. */
  header?: ReactNode;
  fab?: { label: string; icon?: IconName; actions: FabAction[] };
  /** Rendered last (modals/sheets that belong to this screen). */
  sheet?: ReactNode;
  /** Clear the floating tab bar (screens inside a tab group). */
  inTabs?: boolean;
}

/** The standard list screen: skeleton → data (infinite scroll, pull-to-refresh) / empty / error. */
export function ListScreen<T>({ title, subtitle, onBack, right, query, renderItem, keyExtractor, empty, header, fab, sheet, inTabs }: Props<T>) {
  const t = useTheme();
  const bottom = (inTabs ? TAB_BAR_CLEARANCE : 24) + (fab ? 72 : 0);

  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header title={title} subtitle={subtitle} onBack={onBack} right={right} />
      {header && <View style={{ paddingHorizontal: t.spacing.lg, paddingBottom: t.spacing.md, gap: t.spacing.md }}>{header}</View>}
      {query.isPending ? (
        <Animated.View exiting={FadeOut.duration(160)} style={{ padding: t.spacing.lg, gap: t.spacing.sm }}>{[0, 1, 2, 3, 4].map((i) => <SkeletonRow key={i} />)}</Animated.View>
      ) : query.isError && query.items.length === 0 ? (
        <ErrorState title="Couldn't load" message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <AnimatedList
          data={query.items}
          keyExtractor={keyExtractor}
          renderItem={({ item, index }) => <>{renderItem(item, index)}</>}
          refreshing={query.isRefetching && !query.isFetchingNextPage}
          onRefresh={() => void query.refetch()}
          onEndReached={() => { if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage(); }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={<EmptyState title={empty.title} message={empty.message} fallbackIcon={empty.icon} action={empty.action} />}
          ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator color={t.colors.primary} style={{ padding: t.spacing.lg }} /> : null}
          contentContainerStyle={{ paddingBottom: bottom }}
        />
      )}
      {sheet}
      {fab && <Fab label={fab.label} icon={fab.icon} actions={fab.actions} bottom={inTabs ? TAB_BAR_CLEARANCE : 24} />}
    </View>
  );
}
