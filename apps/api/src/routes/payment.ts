import express, { Router } from "express";
import * as c from "../controllers/paymentController.js";
import { authorize } from "../middlewares/authorize.js";
import { paymentLimiter } from "../middlewares/rateLimiter.js";
import { validateBody, validateQuery } from "../middlewares/validate.js";
import { paginationQuery, createOrderSchema, verifyPaymentSchema } from "../validators/schemas.js";

/**
 * Razorpay webhook. No auth (Razorpay calls it; the HMAC signature is the auth) and it needs the
 * RAW body, so app.ts must mount this BEFORE express.json(): app.use("/api/payment/webhook", webhookRouter).
 */
export const webhookRouter = Router();
webhookRouter.post("/", express.raw({ type: "application/json", limit: "1mb" }), c.webhookHandler);

/** Authenticated payment routes. Mounted behind `authenticate` only, never `requireActiveAccount` (unpaid users must be able to pay). */
const r = Router();
const payer = authorize("medical_owner", "purchaser");
r.get("/plans", c.plans);
r.get("/history", payer, validateQuery(paginationQuery), c.history);
r.post("/create-order", payer, paymentLimiter, validateBody(createOrderSchema), c.createOrderHandler);
r.post("/verify", payer, paymentLimiter, validateBody(verifyPaymentSchema), c.verifyHandler);
export default r;
