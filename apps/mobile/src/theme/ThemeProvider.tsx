import { StatusBar } from "expo-status-bar";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { useThemeStore } from "@store/themeStore";
import { darkTheme, lightTheme, type Theme } from "./theme";

const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const preference = useThemeStore((s) => s.preference);
  const theme = useMemo(() => {
    const mode = preference === "system" ? (system === "dark" ? "dark" : "light") : preference;
    return mode === "dark" ? darkTheme : lightTheme;
  }, [preference, system]);

  return (
    <ThemeContext.Provider value={theme}>
      <StatusBar style={theme.isDark ? "light" : "dark"} />
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error("useTheme must be used inside <ThemeProvider>");
  return t;
}
