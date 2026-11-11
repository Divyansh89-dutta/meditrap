import type { Request, Response } from "express";
import type { Types } from "mongoose";
import { deleteFromCloudinary, uploadToCloudinary, type UploadedFile } from "../config/cloudinary.js";
import { User } from "../models/User.js";
import { Stockist } from "../models/Stockist.js";
import { Purchaser } from "../models/Purchaser.js";
import { Staff } from "../models/Staff.js";
import type { Role } from "../models/roles.js";
import {
  checkApproval, checkSubscription, findAccountForLogin, hasSubscription, type AccountDoc,
} from "../services/accountService.js";
import {
  createSession, refreshSession, requestPasswordReset, resetPassword, revokeSession,
} from "../services/authService.js";
import { getUploadedFile } from "../middlewares/upload.js";
import { badRequest, conflict, unauthorized } from "../utils/errors.js";
import { logEvent } from "../utils/eventLog.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { checkTrialStatus, computeTrialEndDate } from "../utils/trialStatus.js";

const meta = (req: Request) => ({ ip: req.ip, userAgent: req.get("user-agent") });
const modelName = (role: Role) =>
  role === "stockist" ? "Stockist" : role === "purchaser" ? "Purchaser" : role === "staff" ? "Staff" : "User";
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const GENERIC_DUP = "An account with these details already exists";

/** Uploads files and deletes them again if the callback throws, so no orphans are left behind. */
async function withUploads<T>(fn: (up: (field: string, folder: string, required?: boolean) => Promise<string | undefined>) => Promise<T>, req: Request): Promise<T> {
  const done: UploadedFile[] = [];
  const up = async (field: string, folder: string, required = true) => {
    const f = getUploadedFile(req, field);
    if (!f) {
      if (required) throw badRequest(`"${field}" image is required`);
      return undefined;
    }
    const u = await uploadToCloudinary(f.buffer, folder);
    done.push(u);
    return u.ref;
  };
  try {
    return await fn(up);
  } catch (e) {
    await Promise.allSettled(done.map((u) => deleteFromCloudinary(u.publicId)));
    throw e;
  }
}

const accessInfo = (role: Role, doc: AccountDoc) => {
  if (!hasSubscription(role)) return undefined;
  const a = doc as Extract<AccountDoc, { subscriptionPlan?: unknown }>;
  const t = checkTrialStatus(a);
  return {
    accountStatus: a.accountStatus,
    paymentStatus: a.paymentStatus,
    subscriptionPlan: a.subscriptionPlan ?? null,
    subscriptionEndDate: a.subscriptionEndDate ?? null,
    billingProvider: a.billingProvider ?? null,
    autoRenews: a.autoRenews ?? false,
    trial: { active: t.trialActive, endDate: t.trialEndDate, daysRemaining: t.daysRemaining },
  };
};

// ---------- signups ----------
export async function signup(req: Request, res: Response) {
  const b = req.body as { medicalName: string; ownerName: string; address: string; email: string; contactNo: string; drugLicenseNo: string; password: string };
  const drugLicenseNo = b.drugLicenseNo.toUpperCase();
  if (await User.exists({ $or: [{ email: b.email }, { drugLicenseNo }] })) throw conflict(GENERIC_DUP);

  const user = await withUploads(async (up) => {
    const drugLicenseImage = (await up("drugLicenseImage", "licenses"))!;
    const now = new Date();
    return User.create({
      ...b, drugLicenseNo, drugLicenseImage,
      password: await hashPassword(b.password),
      role: "medical_owner",
      accountStatus: "active", paymentStatus: "unpaid",
      trialStartDate: now, trialEndDate: computeTrialEndDate(now), isTrialActive: true, paymentRequired: false,
    });
  }, req);

  logEvent(user._id, "User", "signup_submitted", { role: "medical_owner" });
  const session = await createSession(user, "medical_owner", meta(req));
  res.status(201).json({ success: true, message: "Registered. Your 90-day free trial is active.", user: user.toJSON(), ...session, access: accessInfo("medical_owner", user) });
}

export async function purchaserSignup(req: Request, res: Response) {
  const b = req.body as { fullName: string; email: string; password: string; address: string; contactNo: string };
  if (await Purchaser.exists({ email: b.email })) throw conflict(GENERIC_DUP);

  const purchaser = await withUploads(async (up) => {
    const aadharImage = (await up("aadharImage", "purchasers"))!;
    const photo = (await up("photo", "purchasers"))!;
    const now = new Date();
    return Purchaser.create({
      ...b, aadharImage, photo,
      password: await hashPassword(b.password),
      accountStatus: "active", paymentStatus: "unpaid",
      trialStartDate: now, trialEndDate: computeTrialEndDate(now), isTrialActive: true, paymentRequired: false,
    });
  }, req);

  logEvent(purchaser._id, "Purchaser", "signup_submitted", {});
  const session = await createSession(purchaser, "purchaser", meta(req));
  res.status(201).json({ success: true, message: "Registered. Your 90-day free trial is active.", user: purchaser.toJSON(), ...session, access: accessInfo("purchaser", purchaser) });
}

export async function staffSignup(req: Request, res: Response) {
  const b = req.body as { fullName: string; contact: string; email: string; password: string; address?: string; workForType: "stockist" | "medical"; workForId: string; currentWorkingPlace?: string; isFresher?: boolean };
  if (await Staff.exists({ email: b.email })) throw conflict(GENERIC_DUP);

  const workplace =
    b.workForType === "stockist"
      ? await Stockist.findOne({ _id: b.workForId, status: "approved" }).select("name")
      : await User.findOne({ _id: b.workForId, role: "medical_owner", approved: true }).select("medicalName");
  if (!workplace) throw badRequest("Selected workplace was not found");
  const workForName = "name" in workplace ? workplace.name : workplace.medicalName;

  const staff = await withUploads(async (up) => {
    const image = (await up("image", "staff"))!;
    const aadharCard = (await up("aadharCard", "staff"))!;
    return Staff.create({
      fullName: b.fullName, contact: b.contact, email: b.email, address: b.address,
      currentWorkingPlace: b.currentWorkingPlace, isFresher: b.isFresher ?? false,
      password: await hashPassword(b.password), image, aadharCard,
      workForType: b.workForType, workForId: workplace._id, workForName,
      stockist: b.workForType === "stockist" ? workplace._id : undefined,
    });
  }, req);

  logEvent(staff._id, "Staff", "signup_submitted", { workForType: b.workForType });
  res.status(201).json({ success: true, message: "Registered. Your workplace must approve your account before you can sign in.", user: staff.toJSON() });
}

export async function stockistSignup(req: Request, res: Response) {
  const b = req.body as { name: string; contactPerson?: string; phone: string; email: string; password: string; licenseNumber: string; street?: string; city: string; state: string; pincode?: string };
  if (await Stockist.exists({ email: b.email })) throw conflict(GENERIC_DUP);

  const stockist = await withUploads(async (up) => {
    const licenseImageUrl = await up("licenseImage", "stockists", false);
    const profileImageUrl = await up("profileImage", "stockists", false);
    return Stockist.create({
      name: b.name, contactPerson: b.contactPerson, phone: b.phone, email: b.email,
      password: await hashPassword(b.password), licenseNumber: b.licenseNumber,
      address: { street: b.street, city: b.city, state: b.state, pincode: b.pincode },
      licenseImageUrl, profileImageUrl,
      approved: false, status: "processing",
    });
  }, req);

  logEvent(stockist._id, "Stockist", "signup_submitted", {});
  res.status(201).json({ success: true, message: "Registered. An admin must approve your account before you can sign in.", user: stockist.toJSON() });
}

// ---------- session ----------
export async function login(req: Request, res: Response) {
  const { email, password, role } = req.body as { email: string; password: string; role: Role };
  const account = await findAccountForLogin(email, role);
  if (!(await verifyPassword(password, account?.password)) || !account) throw unauthorized("Invalid credentials", "invalid_credentials");
  const m = modelName(role);

  const approval = checkApproval(role, account);
  if (approval) {
    logEvent(account._id, m, "login_blocked", { code: approval.code });
    res.status(403).json({ success: false, message: approval.message, code: approval.code });
    return;
  }

  const denial = await checkSubscription(role, account);
  if (denial) {
    logEvent(account._id, m, "login_blocked", { code: denial.code });
    const { issueTokens, message, ...rest } = denial;
    // Tokens are issued so the app can open the payment flow (those routes only need authenticate).
    const session = issueTokens ? await createSession(account, role, meta(req)) : {};
    res.status(403).json({ success: false, message, ...rest, ...session, ...(issueTokens && { user: account.toJSON() }), paymentRequired: issueTokens && denial.code !== "pending_admin_verification" });
    return;
  }

  const session = await createSession(account, role, meta(req));
  logEvent(account._id, m, "login_success", { role });
  res.json({ success: true, message: "Login successful", ...session, user: account.toJSON(), role, access: accessInfo(role, account) });
}

export async function refresh(req: Request, res: Response) {
  const session = await refreshSession((req.body as { refreshToken: string }).refreshToken, meta(req));
  res.json({ success: true, ...session });
}

export async function logout(req: Request, res: Response) {
  const { refreshToken, all } = req.body as { refreshToken: string; all?: boolean };
  await revokeSession(refreshToken, all === true);
  res.json({ success: true, message: "Signed out" });
}

export function me(req: Request, res: Response) {
  const { user, account } = req;
  res.json({ success: true, role: user!.role, user: account!.toJSON(), access: accessInfo(user!.role, account!) });
}

export async function updateProfile(req: Request, res: Response) {
  const doc = await User.findById(req.user!._id);
  if (!doc) throw unauthorized();
  doc.set(req.body);
  await doc.save();
  res.json({ success: true, user: doc.toJSON() });
}

// ---------- password reset ----------
const GENERIC_RESET = "If an account exists for that email, a reset link has been sent.";

export async function forgotPassword(req: Request, res: Response) {
  const { email, role } = req.body as { email: string; role: Role };
  // Answer at once and do the work afterwards: the lookup and the SMTP send take longer for a real account, so waiting
  // for them would reveal which emails exist (timing) and let a slow mail server hang the request.
  void requestPasswordReset(email, role).catch((e: unknown) =>
    console.error("[auth] reset email failed:", e instanceof Error ? e.message : e), // never reveal to caller
  );
  res.json({ success: true, message: GENERIC_RESET });
}

export async function resetPasswordHandler(req: Request, res: Response) {
  const b = req.body as { token?: string; role: Role; newPassword: string };
  const token = b.token ?? (req.params as { token?: string }).token ?? "";
  if (!(await resetPassword(b.role, token, b.newPassword))) throw badRequest("Reset link is invalid or has expired");
  res.json({ success: true, message: "Password updated. Please sign in." });
}

// ---------- public lookups (signup pickers) ----------
export async function workplaces(req: Request, res: Response) {
  const { type, q } = req.query as unknown as { type: "stockist" | "medical"; q: string };
  const rx = new RegExp(escapeRegex(q), "i");
  const data =
    type === "stockist"
      ? (await Stockist.find({ status: "approved", name: rx }).select("name address.city").sort({ name: 1 }).limit(20).lean()).map((s) => ({ _id: s._id as Types.ObjectId, name: s.name, city: s.address?.city }))
      : (await User.find({ role: "medical_owner", approved: true, declined: false, medicalName: rx }).select("medicalName").sort({ medicalName: 1 }).limit(20).lean()).map((u) => ({ _id: u._id as Types.ObjectId, name: u.medicalName }));
  res.json({ success: true, data });
}
