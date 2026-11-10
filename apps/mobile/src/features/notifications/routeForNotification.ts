import type { Href } from "expo-router";
import type { Role } from "@api/types";

/**
 * Payload contract for push notifications the server sends (in `data`):
 *   { type: "demand" | "urgent" | "announcement", id: string }
 * `id` is the demand id (pharmacy/stockist), urgent-request id, or announcement id.
 */
export function routeForNotification(role: Role | null, data: Record<string, unknown> | undefined): Href | null {
  const type = data?.type;
  const id = typeof data?.id === "string" && /^[a-f0-9]{24}$/i.test(data.id) ? data.id : null; // ignore malformed ids
  if (!role || !id) return null;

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
