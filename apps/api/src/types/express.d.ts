import type { AuthPrincipal } from "../models/roles.js";
import type { AccountDoc } from "../services/accountService.js";

declare global {
  namespace Express {
    interface Request {
      /** Set by `authenticate`. */
      user?: AuthPrincipal;
      /** Hydrated account document (no password). Set by `authenticate`. */
      account?: AccountDoc;
    }
  }
}
export {};
