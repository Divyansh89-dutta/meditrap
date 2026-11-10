import type { Request, Response } from "express";
import { SUBSCRIPTION_PLANS, type PlanKey } from "../config/subscriptionPlans.js";
import { Payment } from "../models/Payment.js";
import { createOrder, handleWebhook, verifyPayment } from "../services/paymentService.js";
import { paged } from "../utils/pagination.js";

export const plans = (_req: Request, res: Response) =>
  void res.json({ success: true, data: Object.values(SUBSCRIPTION_PLANS) });

export async function createOrderHandler(req: Request, res: Response) {
  const { planKey } = req.body as { planKey: PlanKey };
  const order = await createOrder(req.account!, req.user!.role, planKey);
  res.json({ success: true, ...order });
}

export async function verifyHandler(req: Request, res: Response) {
  const { applied, payment } = await verifyPayment(req.user!._id, req.body as Parameters<typeof verifyPayment>[1]);
  res.json({
    success: true,
    message: "Payment verified. Awaiting admin approval.",
    alreadyProcessed: !applied,
    payment: { orderId: payment.orderId, status: payment.status, planKey: payment.planKey, amount: payment.amount },
  });
}

export async function history(req: Request, res: Response) {
  const { page, limit } = req.query as unknown as { page: number; limit: number };
  res.json(await paged(Payment, { userId: req.user!._id }, { page, limit, select: "orderId paymentId amount currency planKey status verifiedAt createdAt" }));
}

/** Razorpay -> us. `req.body` is the raw Buffer (see webhookRouter). */
export async function webhookHandler(req: Request, res: Response) {
  await handleWebhook(req.body as Buffer, req.get("x-razorpay-signature"));
  res.json({ success: true });
}
