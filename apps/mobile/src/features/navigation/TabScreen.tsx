import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useTheme } from "@theme";
import { Header, TAB_BAR_CLEARANCE, type HeaderProps } from "@ui";

/** Standard tab screen: header + scrollable body that clears the floating tab bar. */
export function TabScreen({ children, ...header }: HeaderProps & { children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.background }}>
      <Header {...header} />
      <ScrollView contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.lg, paddingBottom: TAB_BAR_CLEARANCE + t.spacing.xl }} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </View>
  );
}
