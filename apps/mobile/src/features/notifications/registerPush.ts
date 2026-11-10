import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/**
 * Asks for permission and returns this device's Expo push token, or null when push isn't possible here
 * (web, simulators, Expo Go, permission denied, or no EAS project id yet). Never throws.
 */
export async function registerForPush(): Promise<string | null> {
  try {
    if (Platform.OS === "web" || !Device.isDevice) return null;
    if (Constants.executionEnvironment === "storeClient") return null; // Expo Go can't receive remote push

    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Meditrap", importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 200, 150, 200], lightColor: "#0D9488",
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    const status = existing.status === "granted" ? "granted" : (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      console.warn("[push] no EAS project id: run `eas init` and set EAS_PROJECT_ID to enable push tokens");
      return null;
    }
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch (e) {
    console.warn("[push] registration failed:", e instanceof Error ? e.message : e);
    return null;
  }
}
