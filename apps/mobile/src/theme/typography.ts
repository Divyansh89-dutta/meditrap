import type { TextStyle } from "react-native";

/** Inter, loaded in the root layout. With custom fonts RN needs one family per weight (no fontWeight). */
export const fonts = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
} as const;

export type TypographyVariant =
  | "displayLarge" | "displayMedium" | "headlineLarge" | "headlineMedium" | "titleLarge" | "titleMedium"
  | "bodyLarge" | "bodyMedium" | "bodySmall" | "labelLarge" | "labelSmall";

type Style = Pick<TextStyle, "fontFamily" | "fontSize" | "lineHeight" | "letterSpacing" | "textTransform">;

export const typography: Record<TypographyVariant, Style> = {
  displayLarge: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 40, letterSpacing: -0.5 },
  displayMedium: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, letterSpacing: -0.3 },
  headlineLarge: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 32, letterSpacing: -0.2 },
  headlineMedium: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 28 },
  titleLarge: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 26 },
  titleMedium: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 24 },
  bodyLarge: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  bodyMedium: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  bodySmall: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  labelLarge: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  labelSmall: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 16, letterSpacing: 0.8, textTransform: "uppercase" },
};

/** Caps OS font scaling so large-text accessibility settings grow text without breaking layouts. */
export const MAX_FONT_SCALE = 1.4;
