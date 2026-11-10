import { Image } from "expo-image";
import { MotiView } from "moti";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useTheme } from "@theme";
import { hashIndex, initials } from "@utils/format";
import { Text } from "./Text";

export interface AvatarProps {
  name: string;
  uri?: string | null;
  size?: number;
  /** true = online (pulsing green dot), false = offline (grey dot), undefined = no dot. */
  online?: boolean;
}

export function Avatar({ name, uri, size = 44, online }: AvatarProps) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const tints = [t.colors.primary, t.colors.accent, t.colors.secondary, t.colors.info];
  const tint = tints[hashIndex(name, tints.length)] ?? t.colors.primary;
  const dot = Math.max(10, size * 0.26);

  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="image" accessibilityLabel={`${name}${online === undefined ? "" : online ? ", online" : ", offline"}`}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.colors.surfaceMuted }} contentFit="cover" transition={200} />
      ) : (
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `${tint}26`, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: `${tint}55` }}>
          <Text variant="labelLarge" style={{ color: t.isDark ? tint : t.colors.primaryText, fontSize: size * 0.38, lineHeight: size * 0.5 }}>{initials(name)}</Text>
        </View>
      )}
      {online !== undefined && (
        <View style={{ position: "absolute", right: -1, bottom: -1, width: dot, height: dot, alignItems: "center", justifyContent: "center" }}>
          {online && !reduced && (
            <MotiView
              from={{ opacity: 0.5, scale: 1 }}
              animate={{ opacity: 0, scale: 2 }}
              transition={{ type: "timing", duration: 1400, loop: true }}
              style={{ position: "absolute", width: dot, height: dot, borderRadius: dot / 2, backgroundColor: t.colors.success }}
            />
          )}
          <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: online ? t.colors.success : t.colors.textTertiary, borderWidth: 2, borderColor: t.colors.surface }} />
        </View>
      )}
    </View>
  );
}
