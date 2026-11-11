import { detachToken } from "../services/pushService.js";
import type { Request, Response } from "express";
import { deleteAccount } from "../services/accountDeletion.js";
import { findAccountForLogin } from "../services/accountService.js";
import { profileSchemas } from "../validators/business.js";
import { badRequest, forbidden, unauthorized } from "../utils/errors.js";
import { verifyPassword } from "../utils/password.js";

export const getProfile = (req: Request, res: Response) =>
  void res.json({ success: true, role: req.user!.role, user: req.account!.toJSON() });

export async function updateProfile(req: Request, res: Response) {
  const role = req.user!.role;
  const patch = profileSchemas[role].parse(req.body) as Record<string, unknown>; // per-role whitelist; unknown keys rejected/stripped
  if (!Object.keys(patch).length) throw badRequest("No editable fields provided");
  const a = patch.address;
  if (role === "stockist" && a && typeof a === "object") {
    delete patch.address;
    for (const [k, v] of Object.entries(a)) patch[`address.${k}`] = v;
  }
  // stockists must not self-edit admin-only fields
  if (role === "stockist") for (const k of ["name", "licenseNumber", "companies"]) delete patch[k];
  const doc = req.account!;
  doc.set(patch);
  await doc.save();
  res.json({ success: true, user: doc.toJSON() });
}

export async function registerPushToken(req: Request, res: Response) {
  const doc = req.account!;
  const { token } = req.body as { token: string };
  await detachToken(token, doc._id); // a token registered here must not stay on another account
  const next = [token, ...doc.pushTokens.filter((t) => t !== token)].slice(0, 5); // newest first, max 5 devices
  doc.set("pushTokens", next);
  await doc.save();
  res.json({ success: true });
}

/** Sign-out on this device: stop pushing to it. */
export async function removePushToken(req: Request, res: Response) {
  const doc = req.account!;
  const { token } = req.body as { token: string };
  doc.set("pushTokens", doc.pushTokens.filter((t) => t !== token));
  await doc.save();
  res.json({ success: true });
}

export async function removeAccount(req: Request, res: Response) {
  const u = req.user!;
  if (u.role === "admin") throw forbidden("Admin accounts cannot be self-deleted");
  const { password } = req.body as { password: string };
  const withPw = u.email ? await findAccountForLogin(u.email, u.role) : null;
  if (!withPw || String(withPw._id) !== String(u._id)) throw unauthorized();
  if (!(await verifyPassword(password, withPw.password))) throw unauthorized("Incorrect password", "invalid_credentials");
  await deleteAccount(withPw, u.role);
  res.json({ success: true, message: "Your account and personal data have been deleted." });
}
