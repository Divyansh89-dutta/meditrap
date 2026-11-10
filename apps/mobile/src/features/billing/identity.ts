import type { Role } from "@api/types";

/** RevenueCat appUserID. Must match appUserIdFor() in apps/api/src/services/billingService.ts. */
export const appUserIdFor = (role: Role, id: string) => `${role === "purchaser" ? "purchaser" : "user"}:${id}`;
