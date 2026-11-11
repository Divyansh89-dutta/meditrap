import type { Href } from "expo-router";
import type { Role } from "@api/types";

/**
 * Payload contract for push notifications the server sends (in `data`, see apps/api/src/services/pushService.ts):
 *   { type: "demand" | "urgent" | "announcement", id }   id = demand id (pharmacy/stockist), urgent-request id, announcement id
 *   { type: "payment" }                                  opens the subscription screen
 *   { type: "account" }                                  approval decisions: opens home (the gate shows the new state)
 */
export function routeForNotification(role: Role | null, data: Record<string, unknown> | undefined): Href | null {
  if (!role) return null;
  const type = data?.type;
  if (type === "payment") return role === "medical_owner" || role === "purchaser" ? "/subscription-plans" : null;
  if (type === "account") return "/";

  const id = typeof data?.id === "string" && /^[a-f0-9]{24}$/i.test(data.id) ? data.id : null; // ignore malformed ids
  if (!id) return null;
  if (type === "announcement") return { pathname: "/announcement/[id]", params: { id } };
  if (type === "urgent") {
    if (role === "medical_owner") return { pathname: "/medical/urgent/[id]", params: { id } };
    if (role === "purchaser") return { pathname: "/purchaser/urgent/[id]", params: { id } };
  }
  if (type === "demand") {
    if (role === "medical_owner") return { pathname: "/medical/demand/[id]", params: { id } };
    if (role === "stockist") return { pathname: "/stockist/order/[id]", params: { id } };
  }
  return null;
}
