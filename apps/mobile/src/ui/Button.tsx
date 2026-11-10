import { LinearGradient } from "expo-linear-gradient";
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { springs, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  leftIcon?: IconName;
  rightIcon?: IconName;
  fullWidth?: boolean;
  style?: ViewStyle;
  accessibilityHint?: string;
  testID?: string;
}

const HEIGHT: Record<ButtonSize, number> = { sm: 40, md: 48, lg: 56 };
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  label, onPress, variant = "primary", size = "md", loading = false, disabled = false,
  leftIcon, rightIcon, fullWidth = true, style, accessibilityHint, testID,
}: ButtonProps) {
  const t = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const inactive = disabled || loading;

  // Danger uses a darker red in light mode so white text keeps 4.5:1 contrast.
  const dangerBg = t.isDark ? t.colors.error : "#B91C1C";
  const dangerFg = t.isDark ? "#450A0A" : "#FFFFFF";
  const fg =
    variant === "primary" ? t.colors.onPrimary :
    variant === "danger" ? dangerFg :
    variant === "secondary" || variant === "outline" || variant === "ghost" ? t.colors.primaryText : t.colors.text;
  const bg =
    variant === "secondary" ? t.colors.glass :
    variant === "danger" ? dangerBg : "transparent";

  const container: ViewStyle = {
    height: HEIGHT[size],
    borderRadius: t.radius.lg,
    paddingHorizontal: size === "sm" ? t.spacing.lg : t.spacing.xl,
    backgroundColor: bg,
    borderWidth: variant === "outline" ? 1.5 : 0,
    borderColor: variant === "outline" ? t.colors.primary : undefined,
    alignSelf: fullWidth ? "stretch" : undefined,
    overflow: "hidden",
    opacity: disabled ? 0.5 : 1,
    ...(variant === "primary" && !disabled ? t.shadows.glow : null),
  };

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      hitSlop={size === "sm" ? 6 : 0}
      onPressIn={() => { scale.value = withSpring(0.97, springs.snappy); }}
      onPressOut={() => { scale.value = withSpring(1, springs.snappy); }}
      onPress={() => { haptic.light(); onPress?.(); }}
      style={[container, animated]}
    >
      {variant === "primary" && (
        <LinearGradient colors={t.colors.gradientPrimary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      )}
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            {leftIcon && <Icon name={leftIcon} size={size === "sm" ? 18 : 20} color={fg} />}
            <Text variant={size === "sm" ? "labelLarge" : "titleMedium"} style={{ color: fg, fontFamily: t.typography.labelLarge.fontFamily }} numberOfLines={1}>
              {label}
            </Text>
            {rightIcon && <Icon name={rightIcon} size={size === "sm" ? 18 : 20} color={fg} />}
          </>
        )}
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
});
