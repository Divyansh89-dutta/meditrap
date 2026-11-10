import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Tokens go to the OS keychain/keystore (SecureStore). The web build has no keychain, so it falls back to
 * localStorage — acceptable for the dev preview only; production targets are iOS and Android.
 */
const web = Platform.OS === "web";

export const secureStorage = {
  async get(key: string): Promise<string | null> {
    try {
      return web ? globalThis.localStorage?.getItem(key) ?? null : await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async set(key: string, value: string): Promise<void> {
    if (web) return void globalThis.localStorage?.setItem(key, value);
    await SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  },
  async remove(key: string): Promise<void> {
    try {
      if (web) globalThis.localStorage?.removeItem(key);
      else await SecureStore.deleteItemAsync(key);
    } catch {
      /* already gone */
    }
  },
};
