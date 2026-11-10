export const PLAN_KEYS = ["monthly", "quarterly", "yearly"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

export interface Plan {
  key: PlanKey;
  label: string;
  /** Amount in paise. */
  amount: number;
  durationInDays: number;
}

export const SUBSCRIPTION_PLANS: Record<PlanKey, Plan> = {
  monthly: { key: "monthly", label: "1 Month", amount: 30_000, durationInDays: 30 },
  quarterly: { key: "quarterly", label: "3 Months", amount: 60_000, durationInDays: 90 },
  yearly: { key: "yearly", label: "12 Months", amount: 120_000, durationInDays: 365 },
};

/**
 * Store product ids (identical in App Store Connect and Play Console, and in RevenueCat). Auto-renewing subscriptions.
 * Store prices are set in each store console; the app always displays the store's own localised price.
 */
export const STORE_PRODUCTS: Record<PlanKey, string> = {
  monthly: "meditrap_monthly",
  quarterly: "meditrap_quarterly",
  yearly: "meditrap_yearly",
};
export const planForStoreProduct = (productId: string | undefined): PlanKey | null =>
  (Object.entries(STORE_PRODUCTS).find(([, id]) => id === productId)?.[0] as PlanKey | undefined) ?? null;

export const isPlanKey = (k: unknown): k is PlanKey =>
  typeof k === "string" && (PLAN_KEYS as readonly string[]).includes(k);

export const getPlan = (k: PlanKey): Plan => SUBSCRIPTION_PLANS[k];
