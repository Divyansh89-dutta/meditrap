import { useMemo } from "react";
import { StyleSheet } from "react-native";
import type { Theme } from "./theme";
import { useTheme } from "./ThemeProvider";

type Styles = Parameters<typeof StyleSheet.create>[0];

/** `const s = useThemedStyles((t) => ({ box: { backgroundColor: t.colors.surface } }))` — recomputed only when the theme changes. */
export function useThemedStyles<T extends Styles>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- factory is a module-level pure function by convention
  return useMemo(() => StyleSheet.create(factory(theme)) as T, [theme]);
}
