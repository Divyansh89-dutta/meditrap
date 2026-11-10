import { useEffect, useState, type Ref } from "react";
import { Pressable, TextInput, View, type LayoutChangeEvent, type TextInputProps, type ViewStyle } from "react-native";
import Animated, {
  interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming,
} from "react-native-reanimated";
import { MAX_FONT_SCALE, durations, easing, useTheme } from "@theme";
import { haptic } from "@utils/haptics";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export interface InputProps extends Omit<TextInputProps, "style" | "placeholder"> {
  label: string;
  error?: string | null;
  helper?: string;
  leftIcon?: IconName;
  containerStyle?: ViewStyle;
  ref?: Ref<TextInput>;
}

const HEIGHT = 58;

/** Floating-label input: label glides up on focus/value, glow ring on focus, shake + haptic on a new error. */
export function Input({ label, error, helper, leftIcon, secureTextEntry, value, onFocus, onBlur, containerStyle, multiline, ref, ...rest }: InputProps) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [labelWidth, setLabelWidth] = useState(0);
  const float = useSharedValue(value ? 1 : 0);
  const focus = useSharedValue(0);
  const shake = useSharedValue(0);
  const hasValue = !!value;

  useEffect(() => {
    float.value = withTiming(focused || hasValue ? 1 : 0, { duration: durations.fast, easing: easing.standard });
    focus.value = withTiming(focused ? 1 : 0, { duration: durations.fast });
  }, [focused, hasValue, float, focus]);

  useEffect(() => {
    if (!error) return;
    haptic.error();
    shake.value = withSequence(withTiming(-8, { duration: 50 }), withRepeat(withTiming(8, { duration: 90 }), 4, true), withTiming(0, { duration: 50 }));
  }, [error, shake]);

  const SCALE = 0.78;
  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(float.value, [0, 1], [0, -(labelWidth * (1 - SCALE)) / 2]) },
      { translateY: interpolate(float.value, [0, 1], [0, multiline ? -14 : -12]) },
      { scale: interpolate(float.value, [0, 1], [1, SCALE]) },
    ],
  }));
  const borderStyle = useAnimatedStyle(() => ({
    borderColor: error ? t.colors.error : interpolateColor(focus.value, [0, 1], [t.colors.border, t.colors.primary]),
    transform: [{ translateX: shake.value }],
  }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: error ? 0 : focus.value }));

  const isSecure = !!secureTextEntry && !reveal;
  const labelColor = error ? t.colors.errorText : focused ? t.colors.primaryText : t.colors.textSecondary;
  const onLabelLayout = (e: LayoutChangeEvent) => setLabelWidth(e.nativeEvent.layout.width);

  return (
    <View style={containerStyle}>
      <View>
        <Animated.View pointerEvents="none" style={[{ position: "absolute", top: -4, left: -4, right: -4, bottom: -4, borderRadius: t.radius.md + 4, borderWidth: 3, borderColor: t.colors.glassBorder }, ringStyle]} />
        <Animated.View
          style={[
            { minHeight: HEIGHT, borderRadius: t.radius.md, borderWidth: 1.5, backgroundColor: t.colors.surface, flexDirection: "row", alignItems: multiline ? "flex-start" : "center", paddingHorizontal: t.spacing.lg },
            borderStyle,
          ]}
        >
          {leftIcon && <View style={{ marginRight: t.spacing.md }}><Icon name={leftIcon} size={20} color={focused ? "primaryText" : "textSecondary"} /></View>}
          <View style={{ flex: 1, justifyContent: "center", minHeight: HEIGHT - 3 }}>
            <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: multiline ? 18 : undefined }, labelStyle]}>
              <Text variant="bodyLarge" onLayout={onLabelLayout} style={{ color: labelColor }} numberOfLines={1}>{label}</Text>
            </Animated.View>
            <TextInput
              {...rest}
              ref={ref}
              value={value}
              multiline={multiline}
              secureTextEntry={isSecure}
              onFocus={(e) => { setFocused(true); onFocus?.(e); }}
              onBlur={(e) => { setFocused(false); onBlur?.(e); }}
              accessibilityLabel={label}
              accessibilityHint={error ?? helper}
              placeholderTextColor={t.colors.textSecondary}
              selectionColor={t.colors.primary}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[
                t.typography.bodyLarge,
                { color: t.colors.text, paddingTop: 20, paddingBottom: 6, minHeight: multiline ? 96 : undefined, textAlignVertical: multiline ? "top" : "center", outlineStyle: "none" } as object,
              ]}
            />
          </View>
          {secureTextEntry && (
            <Pressable accessibilityRole="button" accessibilityLabel={reveal ? "Hide password" : "Show password"} onPress={() => setReveal((r) => !r)} hitSlop={12} style={{ marginLeft: t.spacing.sm, padding: 4 }}>
              <Icon name={reveal ? "eye-off-outline" : "eye-outline"} size={20} color="textSecondary" />
            </Pressable>
          )}
        </Animated.View>
      </View>
      {(error || helper) && (
        <Text variant="bodySmall" color={error ? "errorText" : "textSecondary"} accessibilityLiveRegion="polite" style={{ marginTop: 6, marginLeft: t.spacing.sm }}>
          {error ?? helper}
        </Text>
      )}
    </View>
  );
}
