/** Shapes returned by the Meditrap API (apps/api). Only what the app reads is typed. */
export type Role = "medical_owner" | "admin" | "stockist" | "purchaser" | "staff";
export type AccountStatus = "pending_payment" | "pending_admin_verification" | "active" | "rejected";

/** What the app should show next for a signed-in account. */
export type Gate = "none" | "payment" | "verification";

export interface AccessInfo {
  accountStatus: AccountStatus;
  paymentStatus: "unpaid" | "paid" | "failed";
  subscriptionPlan: "monthly" | "quarterly" | "yearly" | null;
  subscriptionEndDate: string | null;
  trial: { active: boolean; endDate: string | null; daysRemaining: number };
}

/** Union of the four account collections; fields differ per role, so everything but the id is optional. */
export interface AccountUser {
  _id: string;
  email?: string;
  // pharmacy
  medicalName?: string;
  ownerName?: string;
  hasPurchasingCard?: boolean;
  // purchaser / staff
  fullName?: string;
  // stockist
  name?: string;
  contactPerson?: string;
  phone?: string;
  // shared
  role?: string;
  createdAt?: string;
}

export interface SessionResponse {
  success: true;
  accessToken: string;
  refreshToken: string;
  user: AccountUser;
  role?: Role;
  access?: AccessInfo;
}

export interface Paged<T> {
  success: true;
  data: T[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface Plan {
  key: "monthly" | "quarterly" | "yearly";
  label: string;
  /** paise */
  amount: number;
  durationInDays: number;
}

export interface OrderResponse {
  success: true;
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  plan: Plan;
}

export interface Workplace { _id: string; name: string; city?: string }

export const displayName = (u: AccountUser | null | undefined): string =>
  u?.medicalName ?? u?.fullName ?? u?.name ?? u?.ownerName ?? u?.email ?? "Account";
