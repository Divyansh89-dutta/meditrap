import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny, z } from "zod";

// Zod errors bubble to errorHandler (400 + field errors).
export const validateBody =
  (schema: ZodTypeAny) => (req: Request, _res: Response, next: NextFunction) => {
    req.body = schema.parse(req.body ?? {});
    next();
  };

export const validateParams =
  (schema: ZodTypeAny) => (req: Request, _res: Response, next: NextFunction) => {
    req.params = schema.parse(req.params) as Request["params"];
    next();
  };

/** Express 5 makes req.query a getter, so shadow it on the instance. */
export const validateQuery =
  (schema: ZodTypeAny) => (req: Request, _res: Response, next: NextFunction) => {
    const value = schema.parse(req.query);
    Object.defineProperty(req, "query", { value, configurable: true, enumerable: true, writable: true });
    next();
  };

export type Infer<T extends ZodTypeAny> = z.infer<T>;
