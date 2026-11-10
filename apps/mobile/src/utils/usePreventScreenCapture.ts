import { preventScreenCaptureAsync, allowScreenCaptureAsync } from "expo-screen-capture";
import { useEffect } from "react";
import { Platform } from "react-native";

/**
 * Blocks screenshots/recordings (Android FLAG_SECURE, iOS capture blackout) while a screen showing identity
 * documents is mounted. Opt-in per screen: blocking app-wide would also break accessibility tools and store screenshots.
 */
export function usePreventScreenCapture(enabled = true, key = "sensitive") {
  useEffect(() => {
    if (!enabled || Platform.OS === "web") return;
    preventScreenCaptureAsync(key).catch(() => undefined);
    return () => void allowScreenCaptureAsync(key).catch(() => undefined);
  }, [enabled, key]);
}
