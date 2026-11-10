import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { useTheme, type ThemeColors } from "@theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export interface IconProps {
  name: IconName;
  size?: number;
  color?: keyof ThemeColors | (string & {});
}

/** Decorative by default (hidden from screen readers); put the meaning on the parent's accessibilityLabel. */
export function Icon({ name, size = 22, color = "text" }: IconProps) {
  const t = useTheme();
  const c = (t.colors as unknown as Record<string, string>)[color as string] ?? (color as string);
  return <Ionicons name={name} size={size} color={c} accessibilityElementsHidden importantForAccessibility="no" />;
}
