import type { NextFunction, Request, Response } from "express";
import type { Role } from "../models/roles.js";
import { forbidden, unauthorized } from "../utils/errors.js";

/** Role gate. Fails closed if `authenticate` did not run first. */
export const authorize =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden("Access denied. Insufficient privileges.");
    next();
  };

export const isAdmin = authorize("admin");
export const isAdminOrStockist = authorize("admin", "stockist");
