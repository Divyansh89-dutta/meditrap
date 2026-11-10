import { Text as RNText, type TextProps as RNTextProps } from "react-native";
import { MAX_FONT_SCALE, useTheme, type ThemeColors, type TypographyVariant } from "@theme";

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  /** Colour token name. */
  color?: keyof ThemeColors;
  align?: "left" | "center" | "right";
}

/** Themed text: one place for fonts, colour tokens and the large-text cap. */
export function Text({ variant = "bodyMedium", color = "text", align, style, maxFontSizeMultiplier = MAX_FONT_SCALE, ...rest }: TextProps) {
  const t = useTheme();
  return <RNText {...rest} maxFontSizeMultiplier={maxFontSizeMultiplier} style={[t.typography[variant], { color: t.colors[color] as string }, align && { textAlign: align }, style]} />;
}
