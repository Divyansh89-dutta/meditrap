import { darkColors, lightColors, type ThemeColors } from "./colors";
import { createShadows, type Shadows } from "./shadows";
import { radius, spacing } from "./spacing";
import { typography } from "./typography";

export interface Theme {
  mode: "light" | "dark";
  isDark: boolean;
  colors: ThemeColors;
  typography: typeof typography;
  spacing: typeof spacing;
  radius: typeof radius;
  shadows: Shadows;
}

const build = (mode: Theme["mode"]): Theme => {
  const colors = mode === "dark" ? darkColors : lightColors;
  return { mode, isDark: mode === "dark", colors, typography, spacing, radius, shadows: createShadows(mode === "dark", colors.primary) };
};

export const lightTheme = build("light");
export const darkTheme = build("dark");
