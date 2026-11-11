import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "@api/client";
import { errorMessage } from "@api/errors";
import { useCreateOrder, usePlans } from "@api/hooks/usePayment";
import { refreshMe } from "@api/hooks/useUser";
import type { Plan } from "@api/types";
import { useAuthStore } from "@store/authStore";
import { analytics, AnalyticsEvents } from "@utils/analytics";
import { formatINR } from "@utils/format";
import { toast } from "@ui";
import { billingMode } from "./mode";
import { PLAN_LABELS, PLAN_ORDER, planForProduct } from "./products";
import { loadPackages, purchase, purchasesConfigured, restore, waitForIdentity, type StorePackage } from "./purchases";

export const BEST_PLAN: Plan["key"] = "yearly";

export interface PlanRow {
  key: Plan["key"];
  label: string;
  /** What to show as the price. For store billing this is the store's own localised string (required by Apple). */
  priceLabel: string;
  perMonthLabel?: string;
  pkg?: StorePackage;
}

const perMonth = (p: Plan) => formatINR(Math.round(p.amount / Math.max(1, Math.round(p.durationInDays / 30.4167))));

/** Pick a plan and pay: store billing on iOS/Android (RevenueCat), Razorpay only in debug builds. One shape for both screens. */
export function usePlanPicker() {
  const router = useRouter();
  const [selected, setSelected] = useState<Plan["key"]>(BEST_PLAN);
  const [paying, setPaying] = useState(false);

  useEffect(() => { analytics.track(AnalyticsEvents.SUBSCRIPTION_SCREEN_VIEW); }, []);

  const razorpayPlans = usePlans();
  const createOrder = useCreateOrder();
  const storeRows = useQuery({
    queryKey: ["store-offerings"],
    enabled: billingMode === "store",
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<PlanRow[]> => {
      const pkgs = await loadPackages();
      const rows: PlanRow[] = [];
      for (const k of PLAN_ORDER) {
        const p = pkgs.find((x) => planForProduct(x.productId) === k);
        if (p) rows.push({ key: k, label: PLAN_LABELS[k], priceLabel: p.priceString, perMonthLabel: k === "monthly" ? undefined : p.perMonthString, pkg: p.pkg });
      }
      return rows;
    },
  });

  const rows: PlanRow[] =
    billingMode === "store" ? storeRows.data ?? []
    : billingMode === "razorpay" ? (razorpayPlans.data ?? []).map((p) => ({ key: p.key, label: p.label, priceLabel: formatINR(p.amount), perMonthLabel: p.durationInDays > 31 ? perMonth(p) : undefined }))
    : [];
  const query = billingMode === "store" ? storeRows : razorpayPlans;
  const chosen = rows.find((r) => r.key === selected);

  /** After a purchase/restore: the SERVER checks with RevenueCat, then we re-read the account so the gate moves on. */
  const finish = async (): Promise<boolean> => {
    let active = false;
    for (let attempt = 0; attempt < 2 && !active; attempt++) {
      try {
        active = (await api.post<{ active: boolean }>("/billing/sync")).data.active;
      } catch (e) {
        if (attempt === 1) throw e;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    await refreshMe();
    return active;
  };

  const goOn = (plan?: Plan["key"]) => {
    if (plan) analytics.track(AnalyticsEvents.COMPLETE_PAYMENT, { plan, price: chosen?.priceLabel }); // not for "restore"
    toast.success("Payment received");
    if (useAuthStore.getState().gate === "verification") router.replace({ pathname: "/payment-pending", params: { celebrate: "1" } });
    else router.replace("/");
  };

  const pay = async () => {
    if (!chosen || paying) return;
    analytics.track(AnalyticsEvents.START_PAYMENT, { plan: chosen.key });
    if (billingMode === "razorpay") {
      createOrder.mutate(chosen.key, {
        onSuccess: (o) => router.push({ pathname: "/payment", params: { orderId: o.orderId, amount: String(o.amount), currency: o.currency, keyId: o.keyId, planKey: o.plan.key, planLabel: o.plan.label } }),
        onError: (e) => toast.error("Couldn't start payment", { message: errorMessage(e) }),
      });
      return;
    }
    if (!chosen.pkg || !purchasesConfigured()) return void toast.error("Purchases aren't available right now", { message: "Please try again later." });
    setPaying(true);
    try {
      await waitForIdentity();
      if ((await purchase(chosen.pkg)) === "cancelled") return;
      if (await finish()) goOn(chosen.key);
      else toast.info("Purchase received", { message: "We're confirming it with the store. This usually takes a minute." });
    } catch (e) {
      toast.error("Payment didn't complete", { message: errorMessage(e, "You have not been charged. If you were, tap Restore purchases.") });
    } finally {
      setPaying(false);
    }
  };

  const restorePurchases = async () => {
    setPaying(true);
    try {
      await waitForIdentity();
      await restore();
      if (await finish()) goOn();
      else toast.info("Nothing to restore", { message: "We couldn't find an active subscription on this store account." });
    } catch (e) {
      toast.error("Couldn't restore purchases", { message: errorMessage(e) });
    } finally {
      setPaying(false);
    }
  };

  return {
    mode: billingMode, rows, selected, setSelected, chosen, pay, paying: paying || createOrder.isPending, restorePurchases,
    isPending: billingMode !== "none" && query.isPending, isError: query.isError, error: query.error, refetch: () => void query.refetch(),
  };
}
