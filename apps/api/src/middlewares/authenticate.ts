import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { findAccountById, toPrincipal, checkApproval } from "../services/accountService.js";
import { verifyAccessToken } from "../utils/tokenService.js";
import { forbidden, unauthorized } from "../utils/errors.js";

async function attach(req: Request, token: string, enforceApproval: boolean) {
  const payload = verifyAccessToken(token);
  const account = await findAccountById(payload.role, payload.userId);
  if (!account) throw unauthorized("Account no longer exists", "account_missing");
  if (enforceApproval) {
    const denial = checkApproval(payload.role, account);
    if (denial) throw forbidden(denial.message, denial.code);
  }
  req.user = toPrincipal(account, payload.role);
  req.account = account;
}

const bearer = (req: Request): string | null => {
  const h = req.headers.authorization;
  return h?.startsWith("Bearer ") ? h.slice(7).trim() || null : null;
};

/** Requires a valid access token. Must run BEFORE requireActiveAccount. */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = bearer(req);
  if (!token) throw unauthorized("Access denied. No token provided.", "no_token");
  try {
    await attach(req, token, true);
  } catch (e) {
    if (e instanceof jwt.TokenExpiredError) throw unauthorized("Token expired", "token_expired");
    if (e instanceof jwt.JsonWebTokenError) throw unauthorized("Invalid token", "invalid_token");
    throw e;
  }
  next();
}

/** Attaches the user when a valid token is present; otherwise continues anonymously. */
export async function optionalAuthenticate(req: Request, _res: Response, next: NextFunction) {
  const token = bearer(req);
  if (token) {
    try {
      await attach(req, token, true);
    } catch {
      req.user = undefined;
      req.account = undefined;
    }
  }
  next();
}
