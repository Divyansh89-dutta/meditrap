import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../client";
import { refreshMe } from "./useUser";
import type { OrderResponse, Plan } from "../types";

export const usePlans = () =>
  useQuery({ queryKey: ["plans"], queryFn: async () => (await api.get<{ data: Plan[] }>("/payment/plans")).data.data, staleTime: 60 * 60_000 });

export const useCreateOrder = () =>
  useMutation({ mutationFn: async (planKey: Plan["key"]) => (await api.post<OrderResponse>("/payment/create-order", { planKey })).data });

export interface RazorpayResult { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }

/** Server verifies the signature; afterwards we re-read the account so the gate moves on (verification screen or home). */
export const useVerifyPayment = () =>
  useMutation({
    mutationFn: async (r: RazorpayResult) => {
      await api.post("/payment/verify", r);
      return refreshMe();
    },
  });
