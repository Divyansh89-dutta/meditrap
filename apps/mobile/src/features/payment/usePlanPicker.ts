import { useRouter } from "expo-router";
import { useState } from "react";
import { errorMessage } from "@api/errors";
import { useCreateOrder, usePlans } from "@api/hooks/usePayment";
import type { Plan } from "@api/types";
import { formatINR } from "@utils/format";
import { toast } from "@ui";

export const BEST_PLAN: Plan["key"] = "yearly";

/** Price per month for display (365 days = 12 months, 90 = 3). */
export const perMonthLabel = (p: Plan) => formatINR(Math.round(p.amount / Math.max(1, Math.round(p.durationInDays / 30.4167))));

/** Shared by the plans screen and the payment-required overlay: pick a plan, create the order, open checkout. */
export function usePlanPicker() {
  const router = useRouter();
  const plans = usePlans();
  const createOrder = useCreateOrder();
  const [selected, setSelected] = useState<Plan["key"]>(BEST_PLAN);
  const chosen = plans.data?.find((p) => p.key === selected);

  const pay = () => {
    if (!chosen) return;
    createOrder.mutate(chosen.key, {
      onSuccess: (o) => router.push({ pathname: "/payment", params: { orderId: o.orderId, amount: String(o.amount), currency: o.currency, keyId: o.keyId, planKey: o.plan.key, planLabel: o.plan.label } }),
      onError: (e) => toast.error("Couldn't start payment", { message: errorMessage(e) }),
    });
  };
  return { plans, selected, setSelected, chosen, pay, paying: createOrder.isPending };
}
