import { MotiView } from "moti";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useTheme } from "@theme";
import { Text } from "./Text";

export type BadgeTone = "success" | "warning" | "error" | "info" | "neutral" | "primary";

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  /** Pulsing dot, for live/active states. */
  pulse?: boolean;
  dot?: boolean;
}

export function Badge({ label, tone = "neutral", pulse = false, dot = false }: BadgeProps) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const c = t.colors;
  const palette = {
    success: { bg: c.successBg, fg: c.successText, dot: c.success },
    warning: { bg: c.warningBg, fg: c.warningText, dot: c.warning },
    error: { bg: c.errorBg, fg: c.errorText, dot: c.error },
    info: { bg: c.infoBg, fg: c.infoText, dot: c.info },
    primary: { bg: c.glass, fg: c.primaryText, dot: c.primary },
    neutral: { bg: c.surfaceMuted, fg: c.textSecondary, dot: c.textTertiary },
  }[tone];
  const showDot = dot || pulse;

  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: palette.bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: t.radius.full }}
    >
      {showDot && (
        <View style={{ width: 8, height: 8, alignItems: "center", justifyContent: "center" }}>
          {pulse && !reduced && (
            <MotiView
              from={{ opacity: 0.55, scale: 1 }}
              animate={{ opacity: 0, scale: 2.4 }}
              transition={{ type: "timing", duration: 1200, loop: true, repeatReverse: false }}
              style={{ position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: palette.dot }}
            />
          )}
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: palette.dot }} />
        </View>
      )}
      <Text variant="labelLarge" style={{ color: palette.fg, fontSize: 12, lineHeight: 16 }}>{label}</Text>
    </View>
  );
}
