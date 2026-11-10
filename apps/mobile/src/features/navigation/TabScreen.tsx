import type { ReactNode } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useTheme } from "@theme";
import { Header, TAB_BAR_CLEARANCE, type HeaderProps } from "@ui";

interface Props extends HeaderProps {
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}

/** Standard tab screen: header + scrollable body that clears the floating tab bar. Pull to refresh when `onRefresh` is set. */
export function TabScreen({ children, onRefresh, refreshing = false, ...header }: Props) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header {...header} />
      <ScrollView
        contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: TAB_BAR_CLEARANCE + t.spacing.xl }}
        showsVerticalScrollIndicator={false}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.colors.primary} colors={[t.colors.primary]} progressBackgroundColor={t.colors.surface} /> : undefined}
      >
        {children}
      </ScrollView>
    </View>
  );
}
