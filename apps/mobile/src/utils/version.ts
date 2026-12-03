import Constants from "expo-constants";
import { Platform } from "react-native";

/** The installed app's version ("1.0.0") and, for a support conversation, its build number. */
export const appVersion = Constants.expoConfig?.version ?? "?";
export const appBuild = Platform.OS === "web" ? "" : Platform.OS === "ios" ? Constants.expoConfig?.ios?.buildNumber ?? "" : String(Constants.expoConfig?.android?.versionCode ?? "");
export const versionLabel = `Meditrap v${appVersion}${appBuild ? ` (${appBuild})` : ""}`;

/** Compares dotted versions numerically, left to right: negative if a < b, 0 if equal, positive if a > b. A missing part counts as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
