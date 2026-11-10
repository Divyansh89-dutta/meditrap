import { useEffect } from "react";
import { appUserIdFor } from "./identity";
import { configurePurchases, identify, resetIdentity } from "./purchases";
import { useAuthStore } from "@store/authStore";

/** Mount once in the signed-in shell: links store purchases to this account, and unlinks on sign-out. */
export function useBillingIdentity() {
  const id = useAuthStore((s) => s.user?._id);
  const role = useAuthStore((s) => s.role);
  const status = useAuthStore((s) => s.status);

  useEffect(() => {
    configurePurchases();
    if (status === "authenticated" && id && (role === "medical_owner" || role === "purchaser")) {
      void identify(appUserIdFor(role, id)).catch((e) => console.warn("[billing] identify failed:", e instanceof Error ? e.message : e));
    } else if (status === "anonymous") {
      void resetIdentity().catch(() => undefined);
    }
  }, [id, role, status]);
}
