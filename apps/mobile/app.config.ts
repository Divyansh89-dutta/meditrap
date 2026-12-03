import type { ConfigContext, ExpoConfig } from "expo/config";

const BUNDLE_ID = "com.meditrap.app";
// Bump `version` for every store release; buildNumber/versionCode are auto-incremented by EAS (see eas.json).
const VERSION = "1.0.0";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "Meditrap",
  slug: "meditrap-app",
  scheme: "meditrapapp",
  version: VERSION,
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  newArchEnabled: true,
  backgroundColor: "#F8FFFE",
  splash: {
    image: "./assets/splash-icon.png",
    resizeMode: "contain",
    imageWidth: 180,
    backgroundColor: "#F8FFFE",
    dark: { image: "./assets/splash-icon.png", backgroundColor: "#0B1120" },
  },
  ios: {
    bundleIdentifier: BUNDLE_ID,
    buildNumber: "1",
    supportsTablet: false,
    config: { usesNonExemptEncryption: false },
    // Universal links: needs apple-app-site-association hosted at https://medi-trap.com/.well-known/ (a manual step, see store/release-checklist.md).
    associatedDomains: ["applinks:medi-trap.com"],
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSCameraUsageDescription: "Meditrap uses the camera so you can photograph your drug licence, ID and profile picture for verification.",
      NSPhotoLibraryUsageDescription: "Meditrap needs access to your photos so you can upload your drug licence, ID and profile picture for verification.",
    },
  },
  android: {
    package: BUNDLE_ID,
    versionCode: 1,
    softwareKeyboardLayoutMode: "resize",
    // App links: needs assetlinks.json hosted at https://medi-trap.com/.well-known/. Until it is, these links open in the browser.
    intentFilters: [
      { action: "VIEW", autoVerify: true, data: [{ scheme: "https", host: "medi-trap.com", pathPrefix: "/reset-password" }], category: ["BROWSABLE", "DEFAULT"] },
    ],
    edgeToEdgeEnabled: true,
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundImage: "./assets/adaptive-icon-background.png",
      monochromeImage: "./assets/adaptive-icon-monochrome.png",
    },
    // Only what the features need: CAMERA via expo-image-picker, POST_NOTIFICATIONS via expo-notifications.
    // Storage/audio permissions the old app declared are intentionally gone.
    blockedPermissions: ["android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE", "android.permission.RECORD_AUDIO"],
  },
  web: { bundler: "metro", output: "single", favicon: "./assets/favicon.png" },
  plugins: [
    "expo-router",
    // TODO: replace with your Sentry org/project slugs (the plugin uploads source maps at EAS build time; set SENTRY_AUTH_TOKEN as an EAS secret).
    ["@sentry/react-native/expo", { organization: "meditrap", project: "meditrap-mobile" }],
    "expo-secure-store",
    "expo-font",
    [
      "expo-image-picker",
      {
        photosPermission: "Meditrap needs access to your photos so you can upload your drug licence, ID and profile picture for verification.",
        cameraPermission: "Meditrap uses the camera so you can photograph your drug licence, ID and profile picture for verification.",
        microphonePermission: false,
      },
    ],
    ["expo-notifications", { icon: "./assets/notification-icon.png", color: "#0D9488" }],
  ],
  experiments: { typedRoutes: true },
  extra: {
    // Set EAS_PROJECT_ID after `eas init`; the API URL comes from EXPO_PUBLIC_API_URL (see .env.example).
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
});
