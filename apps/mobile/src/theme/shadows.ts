import type { ViewStyle } from "react-native";

export type ShadowToken = Pick<ViewStyle, "shadowColor" | "shadowOffset" | "shadowOpacity" | "shadowRadius" | "elevation">;
export interface Shadows {
  subtle: ShadowToken;
  medium: ShadowToken;
  strong: ShadowToken;
  /** Teal glow for primary elements (focus rings, hero buttons). */
  glow: ShadowToken;
}

const make = (color: string, y: number, opacity: number, radius: number, elevation: number): ShadowToken => ({
  shadowColor: color,
  shadowOffset: { width: 0, height: y },
  shadowOpacity: opacity,
  shadowRadius: radius,
  elevation,
});

export const createShadows = (isDark: boolean, primary: string): Shadows => {
  const ink = isDark ? "#000000" : "#0F172A";
  const k = isDark ? 2.2 : 1; // shadows need to be stronger to read on dark surfaces
  return {
    subtle: make(ink, 1, 0.06 * k, 3, 1),
    medium: make(ink, 4, 0.08 * k, 12, 4),
    strong: make(ink, 12, 0.14 * k, 24, 10),
    glow: make(primary, 0, isDark ? 0.55 : 0.4, 16, 8),
  };
};
