import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api } from "@api/client";

const projectId = () => Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
async function expoPushToken(): Promise<string | null> {
  const id = projectId();
  if (!id) {
    console.warn("[push] no EAS project id: run `eas init` and set EAS_PROJECT_ID to enable push tokens");
    return null;
  }
  return (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
}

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

    return await expoPushToken();
  } catch (e) {
    console.warn("[push] registration failed:", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * Sign-out: tell the server to stop pushing to this device, so the next person on the phone does not receive this
 * account's notifications. Never prompts, never throws, gives up after 3 s so an offline sign-out is not delayed.
 */
export async function unregisterForPush(): Promise<void> {
  if (Platform.OS === "web" || !Device.isDevice || Constants.executionEnvironment === "storeClient") return;
  const work = (async () => {
    if ((await Notifications.getPermissionsAsync()).status !== "granted") return;
    const token = await expoPushToken();
    if (token) await api.delete("/user/push-token", { data: { token } });
  })();
  await Promise.race([work.catch(() => undefined), new Promise((r) => setTimeout(r, 3000))]);
}
