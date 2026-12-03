import { Linking, Modal as RNModal, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@theme";
import { Button, Icon, Text } from "@ui";
import { useForceUpdate } from "./useForceUpdate";

/** Mount once near the root. A too-old version gets a full-screen blocker; a merely outdated one a dismissable banner. */
export function UpdateGate() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { state, storeUrl, later } = useForceUpdate();
  const open = () => { if (storeUrl) void Linking.openURL(storeUrl); };

  if (state === "required")
    return (
      // No onRequestClose: Android's back button cannot dismiss it.
      <RNModal visible animationType="fade" statusBarTranslucent>
        <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: t.colors.background, alignItems: "center", justifyContent: "center", padding: t.spacing.xl, gap: t.spacing.lg }}>
          <Icon name="cloud-download-outline" size={56} color="primaryText" />
          <Text variant="headlineMedium" align="center" accessibilityRole="header">Update required</Text>
          <Text variant="bodyLarge" color="textSecondary" align="center">A new version of Meditrap is available. Please update to continue.</Text>
          {storeUrl ? <Button label="Update now" size="lg" onPress={open} /> : <Text variant="bodyMedium" color="textSecondary" align="center">Open the app store on your phone and update Meditrap.</Text>}
        </View>
      </RNModal>
    );

  if (state === "available")
    return (
      <Animated.View entering={FadeIn.duration(250)} exiting={FadeOut.duration(150)} accessibilityRole="alert"
        style={{ position: "absolute", left: 16, right: 16, top: insets.top + 8, zIndex: 900, flexDirection: "row", alignItems: "center", gap: t.spacing.sm, padding: t.spacing.md, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceElevated, borderWidth: 1, borderColor: t.colors.border, ...t.shadows.subtle }}>
        <Icon name="sparkles-outline" size={20} color="primaryText" />
        <Text variant="bodyMedium" style={{ flex: 1 }}>A new version is available. Update for the latest features.</Text>
        {storeUrl && <Button label="Update" size="sm" onPress={open} />}
        <Button label="Later" size="sm" variant="ghost" onPress={later} />
      </Animated.View>
    );
  return null;
}
