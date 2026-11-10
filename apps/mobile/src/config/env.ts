/** Typed access to build-time public env. Fails loudly in production instead of calling a wrong host. */
const apiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, "");

if (!apiUrl && !__DEV__) {
  throw new Error("EXPO_PUBLIC_API_URL is not set for this build. Set it with `eas env:create` (see apps/mobile/.env.example).");
}

export const env = {
  apiUrl: apiUrl ?? "http://localhost:5000",
  /** Base URL where privacy-policy.html / terms-of-service.html are hosted (store/ folder). Links are hidden when unset. */
  legalUrl: process.env.EXPO_PUBLIC_LEGAL_URL?.replace(/\/+$/, ""),
} as const;
