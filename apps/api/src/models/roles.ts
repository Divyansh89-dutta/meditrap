import type { Types } from "mongoose";

export const ROLES = ["medical_owner", "admin", "stockist", "purchaser", "staff"] as const;
export type Role = (typeof ROLES)[number];

/** Roles that must hold an active paid/trial subscription. */
export const SUBSCRIPTION_ROLES = ["medical_owner", "purchaser"] as const satisfies readonly Role[];

interface PrincipalBase {
  _id: Types.ObjectId;
  email?: string;
}

/** What `authenticate` attaches to `req.user`. Discriminated on `role`. */
export type AuthPrincipal =
  | (PrincipalBase & { role: "medical_owner" | "admin"; model: "User" })
  | (PrincipalBase & { role: "stockist"; model: "Stockist" })
  | (PrincipalBase & { role: "purchaser"; model: "Purchaser" })
  | (PrincipalBase & { role: "staff"; model: "Staff" });

export const MODEL_FOR_ROLE = {
  medical_owner: "User",
  admin: "User",
  stockist: "Stockist",
  purchaser: "Purchaser",
  staff: "Staff",
} as const satisfies Record<Role, AuthPrincipal["model"]>;
