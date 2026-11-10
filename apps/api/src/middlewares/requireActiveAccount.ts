import type { NextFunction, Request, Response } from "express";
import { checkSubscription } from "../services/accountService.js";
import { unauthorized } from "../utils/errors.js";

/**
 * Subscription/trial gate. MUST run after `authenticate` (the old app mounted it
 * before, so req.user was always undefined and the gate never fired).
 * Fails closed when there is no user.
 */
export async function requireActiveAccount(req: Request, res: Response, next: NextFunction) {
  if (!req.user || !req.account) throw unauthorized();
  const denial = await checkSubscription(req.user.role, req.account);
  if (!denial) return next();
  const { message, issueTokens: _t, ...rest } = denial;
  res.status(403).json({
    success: false,
    message,
    ...rest,
    paymentRequired: denial.code !== "pending_admin_verification" && denial.code !== "account_rejected",
  });
}
