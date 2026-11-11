/** Typed access to build-time public env. Fails loudly in production instead of calling a wrong host. */
const apiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, "");

if (!apiUrl && !__DEV__) {
  throw new Error("EXPO_PUBLIC_API_URL is not set for this build. Set it with `eas env:create` (see apps/mobile/.env.example).");
}

export const env = {
  apiUrl: apiUrl ?? "http://localhost:5000",
  /** RevenueCat public SDK keys (safe to ship; they cannot read or change entitlements server-side). */
  rcIosKey: process.env.EXPO_PUBLIC_RC_IOS_KEY,
  rcAndroidKey: process.env.EXPO_PUBLIC_RC_ANDROID_KEY,
  /** DEV ONLY: "razorpay" lets a debug build use the Razorpay WebView flow. Ignored in production builds (store rules). */
  billingOverride: __DEV__ ? process.env.EXPO_PUBLIC_BILLING : undefined,
  /** Crash reporting. Unset = Sentry fully off. */
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  /** Product analytics (Mixpanel). Unset = analytics fully off. */
  mixpanelToken: process.env.EXPO_PUBLIC_MIXPANEL_TOKEN,
  /** Base URL where privacy-policy.html / terms-of-service.html are hosted (store/ folder). Defaults to the production site so the legal links can never silently disappear from a release build (stores require them). */
  legalUrl: (process.env.EXPO_PUBLIC_LEGAL_URL || "https://medi-trap.com").replace(/\/+$/, ""),
} as const;
