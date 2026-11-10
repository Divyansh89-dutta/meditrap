import AsyncStorage from "@react-native-async-storage/async-storage";
import * as StoreReview from "expo-store-review";
import { Platform } from "react-native";

const KEY = "meditrap.reviewPrompt";
const POSITIVES_NEEDED = 3;
const COOLDOWN_MS = 90 * 86_400_000;

interface State { positives: number; lastAsked?: number }

/**
 * Call after a genuinely good moment (completed an order or urgent request). After 3 of them, and at most once
 * every 90 days, shows the OS's native review sheet (the OS may still decline to show it). Never throws.
 * Don't call it after errors, on launch, or around payments.
 */
export async function recordPositiveEvent(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const s: State = raw ? (JSON.parse(raw) as State) : { positives: 0 };
    s.positives += 1;
    const cooled = !s.lastAsked || Date.now() - s.lastAsked > COOLDOWN_MS;
    if (s.positives >= POSITIVES_NEEDED && cooled && (await StoreReview.isAvailableAsync())) {
      await StoreReview.requestReview();
      s.positives = 0;
      s.lastAsked = Date.now();
    }
    await AsyncStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* a review prompt must never break the app */
  }
}
