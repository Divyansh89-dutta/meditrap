/**
 * Colour tokens. Contrast notes (WCAG AA, 4.5:1 for body text):
 *  - `primary` (#0D9488) is the brand colour for fills/icons/focus rings. White on it is only 3.7:1,
 *    so text on brand fills uses `primaryFill` + `onPrimary`, and teal *text* uses `primaryText`.
 *  - `textTertiary` is decorative/disabled only. Placeholders use `textSecondary`.
 */
export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  primary: string;
  primaryDark: string;
  /** Accessible teal for text/icons on `background`/`surface`. */
  primaryText: string;
  /** Solid fill behind `onPrimary` text (buttons). */
  primaryFill: string;
  onPrimary: string;
  /** Destructive fill + its text (4.5:1 in both themes). */
  dangerFill: string;
  onDanger: string;
  /** Offline/attention banner fill + text. */
  warningFill: string;
  onWarning: string;
  secondary: string;
  accent: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  successText: string;
  warningText: string;
  errorText: string;
  infoText: string;
  successBg: string;
  warningBg: string;
  errorBg: string;
  infoBg: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  border: string;
  borderStrong: string;
  overlay: string;
  glass: string;
  glassBorder: string;
  skeletonBase: string;
  skeletonHighlight: string;
  gradientPrimary: readonly [string, string];
  gradientHero: readonly [string, string, string];
}

export const lightColors: ThemeColors = {
  background: "#F8FFFE",
  surface: "#FFFFFF",
  surfaceElevated: "#FFFFFF",
  surfaceMuted: "#EEF6F5",
  primary: "#0D9488",
  primaryDark: "#0F766E",
  primaryText: "#0F766E",
  primaryFill: "#0F766E",
  onPrimary: "#FFFFFF",
  dangerFill: "#B91C1C",
  onDanger: "#FFFFFF",
  warningFill: "#92400E",
  onWarning: "#FFFFFF",
  secondary: "#1E3A5F",
  accent: "#06B6D4",
  success: "#10B981",
  warning: "#F59E0B",
  error: "#EF4444",
  info: "#0EA5E9",
  successText: "#047857",
  warningText: "#B45309",
  errorText: "#B91C1C",
  infoText: "#0369A1",
  successBg: "rgba(16,185,129,0.12)",
  warningBg: "rgba(245,158,11,0.16)",
  errorBg: "rgba(239,68,68,0.12)",
  infoBg: "rgba(14,165,233,0.12)",
  text: "#0F172A",
  textSecondary: "#64748B",
  textTertiary: "#94A3B8",
  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  overlay: "rgba(15,23,42,0.45)",
  glass: "rgba(13,148,136,0.08)",
  glassBorder: "rgba(13,148,136,0.18)",
  skeletonBase: "#E2ECEB",
  skeletonHighlight: "#F4FAF9",
  gradientPrimary: ["#0F766E", "#115E59"],
  gradientHero: ["#0F766E", "#0E7490", "#1E3A5F"],
};

export const darkColors: ThemeColors = {
  background: "#0B1120",
  surface: "#111827",
  surfaceElevated: "#1F2937",
  surfaceMuted: "#162033",
  primary: "#2DD4BF",
  primaryDark: "#14B8A6",
  primaryText: "#2DD4BF",
  primaryFill: "#2DD4BF",
  onPrimary: "#042F2E",
  dangerFill: "#F87171",
  onDanger: "#450A0A",
  warningFill: "#FBBF24",
  onWarning: "#451A03",
  secondary: "#93C5FD",
  accent: "#22D3EE",
  success: "#34D399",
  warning: "#FBBF24",
  error: "#F87171",
  info: "#38BDF8",
  successText: "#6EE7B7",
  warningText: "#FCD34D",
  errorText: "#FCA5A5",
  infoText: "#7DD3FC",
  successBg: "rgba(52,211,153,0.16)",
  warningBg: "rgba(251,191,36,0.16)",
  errorBg: "rgba(248,113,113,0.16)",
  infoBg: "rgba(56,189,248,0.16)",
  text: "#F1F5F9",
  textSecondary: "#94A3B8",
  textTertiary: "#64748B",
  border: "#334155",
  borderStrong: "#475569",
  overlay: "rgba(2,6,23,0.65)",
  glass: "rgba(45,212,191,0.12)",
  glassBorder: "rgba(45,212,191,0.24)",
  skeletonBase: "#1B2638",
  skeletonHighlight: "#273449",
  gradientPrimary: ["#2DD4BF", "#14B8A6"],
  gradientHero: ["#134E4A", "#0F3D4F", "#0B1120"],
};
