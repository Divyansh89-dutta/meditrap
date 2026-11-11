import Constants from "expo-constants";
import { Platform } from "react-native";
import type { Mixpanel as MixpanelClient } from "mixpanel-react-native";
import { env } from "@config/env";

/**
 * Product analytics (Mixpanel), fire-and-forget. Off unless EXPO_PUBLIC_MIXPANEL_TOKEN is set (and never on web):
 * then the SDK isn't even loaded, and every call is a no-op.
 * Never pass PII (email, phone, address, ID numbers, names) as an event or user property.
 */
export const AnalyticsEvents = {
  SIGN_UP: "Sign Up",
  LOGIN: "Login",
  LOGOUT: "Logout",
  VIEW_DASHBOARD: "View Dashboard",
  CREATE_DEMAND: "Create Demand",
  VIEW_DEMAND: "View Demand",
  SEND_CHAT_MESSAGE: "Send Chat Message",
  CREATE_URGENT_REQUEST: "Create Urgent Request",
  VIEW_URGENT_REQUEST: "View Urgent Request",
  SEARCH_MEDICINE: "Search Medicine",
  VIEW_MEDICINE: "View Medicine",
  VIEW_STOCKIST: "View Stockist",
  START_PAYMENT: "Start Payment",
  COMPLETE_PAYMENT: "Complete Payment",
  VIEW_ADS: "View Ads",
  CLICK_AD: "Click Ad",
  VIEW_ANNOUNCEMENT: "View Announcement",
  REQUEST_PURCHASING_CARD: "Request Purchasing Card",
  SUBSCRIPTION_SCREEN_VIEW: "Subscription Screen View",
  APP_OPEN: "App Open",
  APP_BACKGROUND: "App Background",
  NOTIFICATION_RECEIVED: "Notification Received",
  NOTIFICATION_TAPPED: "Notification Tapped",
} as const;
export type AnalyticsEvent = (typeof AnalyticsEvents)[keyof typeof AnalyticsEvents];
type Props = Record<string, string | number | boolean | null | undefined>;

let mp: MixpanelClient | null = null;
let starting: Promise<void> | null = null;
const run = (fn: (m: MixpanelClient) => void) => {
  if (!mp) return;
  try { fn(mp); } catch { /* analytics must never break the app */ }
};

export const analytics = {
  /** Safe to call repeatedly. */
  init(): Promise<void> {
    if (!env.mixpanelToken || Platform.OS === "web") return Promise.resolve();
    starting ??= (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- deliberate lazy load: no token = SDK never loaded
        const { Mixpanel } = require("mixpanel-react-native") as typeof import("mixpanel-react-native"); // loaded only when enabled
        const client = new Mixpanel(env.mixpanelToken!, false); // false = no automatic events: we track what we choose
        await client.init(false, { appVersion: Constants.expoConfig?.version ?? "unknown", platform: Platform.OS });
        mp = client;
      } catch (e) {
        if (__DEV__) console.warn("[analytics] init failed:", e);
      }
    })();
    return starting;
  },
  identify(userId: string, properties?: Props) {
    run((m) => { void m.identify(userId); if (properties) m.getPeople().set(properties as Record<string, string>); });
  },
  setUserProperties(props: Props) { run((m) => m.getPeople().set(props as Record<string, string>)); },
  track(event: AnalyticsEvent, properties?: Props) { run((m) => m.track(event, properties)); },
  timeEvent(event: AnalyticsEvent) { run((m) => m.timeEvent(event)); },
  reset() { run((m) => m.reset()); },
};
