import { Platform } from "react-native";
import { env } from "@config/env";

/**
 * How this build takes payment:
 *  - "store": Apple/Google billing via RevenueCat. Mandatory for release builds on iOS and Android.
 *  - "razorpay": WebView checkout. Debug builds only, via EXPO_PUBLIC_BILLING=razorpay, to test the legacy flow.
 *  - "none": web preview, which can't take payments.
 */
export type BillingMode = "store" | "razorpay" | "none";

export const billingMode: BillingMode = Platform.OS === "web" ? "none" : env.billingOverride === "razorpay" ? "razorpay" : "store";
