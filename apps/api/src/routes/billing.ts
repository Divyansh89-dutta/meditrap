import { Router } from "express";
import * as c from "../controllers/billingController.js";
import { authorize } from "../middlewares/authorize.js";
import { paymentLimiter } from "../middlewares/rateLimiter.js";

/** Public (header-authenticated) RevenueCat webhook. Mounted in app.ts after the JSON parser, outside the IP rate limiter. */
export const billingWebhookRouter = Router();
billingWebhookRouter.post("/webhook", c.revenueCatWebhook);

/** Authenticated billing routes. Behind `authenticate` only: unpaid users must be able to sync a purchase. */
const r = Router();
r.post("/sync", authorize("medical_owner", "purchaser"), paymentLimiter, c.sync);
export default r;
