import type { Request, Response } from "express";
import { ROLES } from "../models/roles.js";

/**
 * GET /reset-password?token=<64 hex>&role=<role>
 * The password-reset email links here (an https link, which mail apps make tappable). The page hands off to the app
 * through its custom scheme. Both values are validated against a strict pattern before being placed in the page, so
 * nothing the caller sends is ever echoed back unchecked.
 */
const TOKEN = /^[a-f0-9]{64}$/;

const page = (title: string, body: string, head = "") => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${title}</title>${head}
<style>body{font-family:system-ui,sans-serif;background:#f8fffe;color:#0b1120;margin:0;display:grid;place-items:center;min-height:100vh}
main{max-width:420px;padding:32px 24px;text-align:center}h1{font-size:22px}p{color:#475569;line-height:1.5}
a.btn{display:inline-block;background:#0d9488;color:#fff;text-decoration:none;padding:14px 28px;border-radius:12px;font-weight:600;margin:12px 0}</style>
</head><body><main>${body}</main></body></html>`;

export function resetPasswordPage(req: Request, res: Response) {
  const { token, role } = req.query as { token?: unknown; role?: unknown };
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }); // the token is a credential
  if (typeof token !== "string" || !TOKEN.test(token) || typeof role !== "string" || !(ROLES as readonly string[]).includes(role)) {
    return void res.status(400).send(page("Link not valid", "<h1>This reset link is not valid</h1><p>Request a new one from the sign-in screen in the Meditrap app.</p>"));
  }
  const appLink = `meditrapapp://reset-password?token=${token}&role=${role}`;
  res.send(page(
    "Reset your Meditrap password",
    `<h1>Reset your password</h1><p>Opening Meditrap…</p><a class="btn" href="${appLink}">Open Meditrap</a><p>If nothing happens, open this email on the phone where Meditrap is installed and tap the button again. The link is valid for 30 minutes.</p>`,
    `<meta http-equiv="refresh" content="0;url=${appLink}">`,
  ));
}
