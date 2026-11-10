import { useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { MAX_FONT_SCALE, durations, easing, useTheme } from "@theme";
import { Icon } from "./Icon";
import { Text } from "./Text";

export interface SearchBarProps {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  onSubmit?: () => void;
  autoFocus?: boolean;
}

/** Search field that grows a "Cancel" action on focus (the field shrinks to make room). */
export function SearchBar({ value, onChangeText, placeholder = "Search", onSubmit, autoFocus }: SearchBarProps) {
  const t = useTheme();
  const input = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const p = useSharedValue(0);

  const cancelStyle = useAnimatedStyle(() => ({
    width: interpolate(p.value, [0, 1], [0, 68]),
    opacity: p.value,
    marginLeft: interpolate(p.value, [0, 1], [0, 8]),
  }));
  const barStyle = useAnimatedStyle(() => ({ borderColor: p.value > 0.5 ? t.colors.primary : t.colors.border }));

  const set = (f: boolean) => { setFocused(f); p.value = withTiming(f ? 1 : 0, { duration: durations.normal, easing: easing.standard }); };

  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Animated.View style={[{ flex: 1, height: 46, borderRadius: t.radius.full, borderWidth: 1.5, backgroundColor: t.colors.surface, flexDirection: "row", alignItems: "center", paddingHorizontal: t.spacing.lg, gap: t.spacing.sm }, barStyle]}>
        <Icon name="search" size={18} color={focused ? "primaryText" : "textSecondary"} />
        <TextInput
          ref={input}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => set(true)}
          onBlur={() => set(false)}
          onSubmitEditing={onSubmit}
          autoFocus={autoFocus}
          returnKeyType="search"
          placeholder={placeholder}
          placeholderTextColor={t.colors.textSecondary}
          selectionColor={t.colors.primary}
          accessibilityLabel={placeholder}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[t.typography.bodyLarge, { flex: 1, color: t.colors.text, paddingVertical: 0, outlineStyle: "none" } as object]}
        />
        {value.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={12} onPress={() => onChangeText("")}>
            <Icon name="close-circle" size={18} color="textSecondary" />
          </Pressable>
        )}
      </Animated.View>
      <Animated.View style={[{ overflow: "hidden" }, cancelStyle]} pointerEvents={focused ? "auto" : "none"}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel search" hitSlop={8} onPress={() => { onChangeText(""); input.current?.blur(); }}>
          <Text variant="labelLarge" color="primaryText" numberOfLines={1}>Cancel</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}
