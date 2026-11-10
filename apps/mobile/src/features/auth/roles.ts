import type { Role } from "@api/types";
import type { IconName } from "@ui";

export interface RoleMeta {
  role: Role;
  label: string;
  tagline: string;
  icon: IconName;
  /** href of this role's signup screen (admins have none). */
  signup?: "/medical-signup" | "/purchaser-signup" | "/stockist-signup" | "/staff-signup";
}

export const ROLE_META: Record<Role, RoleMeta> = {
  medical_owner: { role: "medical_owner", label: "Medical owner", tagline: "Pharmacy or retailer: order from stockists", icon: "medkit", signup: "/medical-signup" },
  stockist: { role: "stockist", label: "Stockist", tagline: "Wholesaler: receive demands, supply stock", icon: "cube", signup: "/stockist-signup" },
  purchaser: { role: "purchaser", label: "Purchaser", tagline: "Buyer: fulfil urgent requests", icon: "bag-handle", signup: "/purchaser-signup" },
  staff: { role: "staff", label: "Staff", tagline: "Employee of a stockist or pharmacy", icon: "people", signup: "/staff-signup" },
  admin: { role: "admin", label: "Administrator", tagline: "Meditrap operations", icon: "shield-checkmark" },
};

/** Order shown on the welcome screen. */
export const PUBLIC_ROLES: Role[] = ["medical_owner", "stockist", "purchaser", "staff"];
export const isRole = (v: unknown): v is Role => typeof v === "string" && v in ROLE_META;
