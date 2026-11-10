import type { Plan } from "@api/types";

/** Must match STORE_PRODUCTS in apps/api/src/config/subscriptionPlans.ts, App Store Connect, Play Console and RevenueCat. */
export const STORE_PRODUCTS: Record<Plan["key"], string> = {
  monthly: "meditrap_monthly",
  quarterly: "meditrap_quarterly",
  yearly: "meditrap_yearly",
};

export const PLAN_LABELS: Record<Plan["key"], string> = { monthly: "1 Month", quarterly: "3 Months", yearly: "12 Months" };
export const PLAN_ORDER: Plan["key"][] = ["monthly", "quarterly", "yearly"];

export const planForProduct = (productId: string): Plan["key"] | null =>
  PLAN_ORDER.find((k) => STORE_PRODUCTS[k] === productId) ?? null;

/** Where a store subscriber cancels or changes plan (the app can't do it for them). */
export const MANAGE_SUBSCRIPTION_URL = {
  app_store: "https://apps.apple.com/account/subscriptions",
  play_store: "https://play.google.com/store/account/subscriptions",
} as const;
