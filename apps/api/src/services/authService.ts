import { createHash, randomBytes } from "node:crypto";
import type { Model, Types } from "mongoose";
import { env } from "../config/env.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { User } from "../models/User.js";
import { Stockist } from "../models/Stockist.js";
import { Purchaser } from "../models/Purchaser.js";
import { Staff } from "../models/Staff.js";
import type { Role } from "../models/roles.js";
import { findAccountById, checkApproval, toPrincipal, type AccountDoc } from "./accountService.js";
import { sendPasswordResetEmail } from "./mailer.js";
import { hashPassword } from "../utils/password.js";
import { buildTokenPayload, hashToken, issueAccessToken, issueRefreshToken, verifyRefreshToken } from "../utils/tokenService.js";
import { forbidden, unauthorized } from "../utils/errors.js";

export interface SessionMeta { ip?: string; userAgent?: string }
export interface Session { accessToken: string; refreshToken: string }

async function persistRefresh(userId: Types.ObjectId, role: Role, rt: ReturnType<typeof issueRefreshToken>, meta: SessionMeta) {
  await RefreshToken.create({ userId, role, jti: rt.jti, tokenHash: rt.tokenHash, expiresAt: rt.expiresAt, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 200) });
}

export async function createSession(account: AccountDoc, role: Role, meta: SessionMeta): Promise<Session> {
  const payload = buildTokenPayload(account, role);
  const rt = issueRefreshToken(payload);
  await persistRefresh(account._id as Types.ObjectId, role, rt, meta);
  return { accessToken: issueAccessToken(payload), refreshToken: rt.token };
}

/** A lost response is not theft: within this window a spent token is treated as a retry (see refreshSession). */
const REUSE_GRACE_MS = 10_000;

/**
 * Single-use rotation. Replaying a used refresh token revokes every session for that user, EXCEPT right after the
 * rotation: on a flaky mobile network the new token can be issued but the response lost, and the app then legitimately
 * retries with the token it already spent. Within REUSE_GRACE_MS we continue the chain from the successor instead of
 * signing the user out everywhere. (The successor is superseded, so only one chain stays alive.)
 */
export async function refreshSession(rawToken: string, meta: SessionMeta): Promise<Session> {
  let claims;
  try {
    claims = verifyRefreshToken(rawToken);
  } catch {
    throw unauthorized("Invalid refresh token", "invalid_refresh");
  }
  const stored = await RefreshToken.findOne({ jti: claims.jti });
  if (!stored || stored.tokenHash !== hashToken(rawToken)) throw unauthorized("Invalid refresh token", "invalid_refresh");
  if (!stored.revokedAt) return rotate(stored, meta);

  const recent = stored.replacedBy && Date.now() - stored.revokedAt.getTime() < REUSE_GRACE_MS;
  const successor = recent ? await RefreshToken.findOne({ jti: stored.replacedBy, revokedAt: null }) : null;
  if (successor) return rotate(successor, meta);
  await RefreshToken.updateMany({ userId: stored.userId, revokedAt: null }, { revokedAt: new Date() });
  throw unauthorized("Refresh token reuse detected. Please sign in again.", "refresh_reuse");
}

async function rotate(stored: InstanceType<typeof RefreshToken>, meta: SessionMeta): Promise<Session> {
  const account = await findAccountById(stored.role, String(stored.userId));
  if (!account) throw unauthorized("Account no longer exists", "account_missing");
  const denial = checkApproval(stored.role, account);
  if (denial) throw forbidden(denial.message, denial.code);

  const payload = buildTokenPayload(account, stored.role);
  const next = issueRefreshToken(payload);
  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: stored._id, revokedAt: null },
    { revokedAt: new Date(), replacedBy: next.jti },
  );
  if (!claimed) throw unauthorized("Invalid refresh token", "invalid_refresh"); // lost a race = replay
  await persistRefresh(account._id as Types.ObjectId, stored.role, next, meta);
  return { accessToken: issueAccessToken(payload), refreshToken: next.token };
}

/** Revokes one refresh token (or every session of its owner when `all`). Idempotent; never reveals validity. */
export async function revokeSession(rawToken: string, all = false): Promise<void> {
  const stored = await RefreshToken.findOne({ tokenHash: hashToken(rawToken) });
  if (!stored) return;
  const now = new Date();
  if (all) await RefreshToken.updateMany({ userId: stored.userId, revokedAt: null }, { revokedAt: now });
  else if (!stored.revokedAt) await RefreshToken.updateOne({ _id: stored._id }, { revokedAt: now });
}

// ---------- password reset ----------
interface Resettable {
  email?: string;
  password?: string;
  resetPasswordToken?: string;
  resetPasswordExpires?: Date;
  role?: string;
}
const resetModel = (role: Role) =>
  ((role === "stockist" ? Stockist : role === "purchaser" ? Purchaser : role === "staff" ? Staff : User) as unknown) as Model<Resettable>;
const roleFilter = (role: Role) => (role === "admin" || role === "medical_owner" ? { role } : {});
const RESET_TTL_MS = 30 * 60 * 1000;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function requestPasswordReset(email: string, role: Role): Promise<void> {
  const M = resetModel(role);
  const doc = await M.findOne({ email, ...roleFilter(role) }).select("_id email");
  if (!doc) return;
  const token = randomBytes(32).toString("hex");
  await M.updateOne({ _id: doc._id }, { resetPasswordToken: sha256(token), resetPasswordExpires: new Date(Date.now() + RESET_TTL_MS) });
  // An https link: mail apps do not make custom-scheme links tappable. The API's own /reset-password page hands off to the app.
  const base = env.PUBLIC_URL ? `${env.PUBLIC_URL.replace(/\/+$/, "")}/reset-password` : "meditrapapp://reset-password";
  await sendPasswordResetEmail(email, `${base}?token=${token}&role=${role}`);
}

export async function resetPassword(role: Role, token: string, newPassword: string): Promise<boolean> {
  const M = resetModel(role);
  const doc = await M.findOne({
    resetPasswordToken: sha256(token),
    resetPasswordExpires: { $gt: new Date() },
    ...roleFilter(role),
  }).select("_id");
  if (!doc) return false;
  await M.updateOne(
    { _id: doc._id },
    { password: await hashPassword(newPassword), $unset: { resetPasswordToken: 1, resetPasswordExpires: 1 } },
  );
  await RefreshToken.updateMany({ userId: doc._id, revokedAt: null }, { revokedAt: new Date() });
  return true;
}

export { toPrincipal };
