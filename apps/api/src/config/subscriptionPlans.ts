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

export const isPlanKey = (k: unknown): k is PlanKey =>
  typeof k === "string" && (PLAN_KEYS as readonly string[]).includes(k);

export const getPlan = (k: PlanKey): Plan => SUBSCRIPTION_PLANS[k];
