import { Router, type RequestHandler } from "express";
import * as c from "../controllers/authController.js";
import { authenticate } from "../middlewares/authenticate.js";
import { authorize } from "../middlewares/authorize.js";
import { forgotEmailLimiter, forgotIpLimiter, generalLimiter, loginLimiter, refreshLimiter, resetLimiter, signupLimiter } from "../middlewares/rateLimiter.js";
import { optimizeUpload } from "../middlewares/optimizeUpload.js";
import { cleanupUploads, handleUploadError, imageUpload, validateUploadedFiles } from "../middlewares/upload.js";
import { validateBody, validateQuery, validateParams } from "../middlewares/validate.js";
import * as s from "../validators/schemas.js";

const r = Router();

/** upload → content check → body validation → handler (multipart bodies only exist after multer). */
const multipart = (fields: string[], schema: Parameters<typeof validateBody>[0], handler: RequestHandler) =>
  [
    signupLimiter,
    cleanupUploads,
    imageUpload.fields(fields.map((name) => ({ name, maxCount: 1 }))),
    handleUploadError,
    validateUploadedFiles,
    optimizeUpload,
    validateBody(schema),
    handler,
  ] as const;

r.post("/signup", ...multipart(["drugLicenseImage"], s.signupSchema, c.signup));
r.post("/purchaser-signup", ...multipart(["aadharImage", "photo"], s.purchaserSignupSchema, c.purchaserSignup));
r.post("/staff-signup", ...multipart(["image", "aadharCard"], s.staffSignupSchema, c.staffSignup));
r.post("/stockist-signup", ...multipart(["licenseImage", "profileImage"], s.stockistSignupSchema, c.stockistSignup));

r.post("/login", loginLimiter, validateBody(s.loginSchema), c.login);
r.post("/refresh", refreshLimiter, validateBody(s.refreshSchema), c.refresh);
r.post("/logout", refreshLimiter, validateBody(s.logoutSchema), c.logout);

r.post("/forgot-password", forgotIpLimiter, forgotEmailLimiter, validateBody(s.forgotPasswordSchema), c.forgotPassword);
r.post("/reset-password", resetLimiter, validateBody(s.resetPasswordSchema), c.resetPasswordHandler);
r.post("/reset-password/:token", resetLimiter, validateParams(s.resetTokenParams), validateBody(s.resetPasswordByParamSchema), c.resetPasswordHandler);

// Signup workplace pickers: public but minimal (name only, 2+ char search, capped).
r.get("/workplaces", generalLimiter, validateQuery(s.workplaceQuery), c.workplaces);
r.get("/medical-owners", generalLimiter, validateQuery(s.workplaceQuery.extend({ type: s.workplaceQuery.shape.type.default("medical") })), c.workplaces);

// Authenticated but deliberately NOT behind requireActiveAccount, so unpaid users can still see their status.
r.get("/me", authenticate, c.me);
r.put("/profile", authenticate, authorize("medical_owner"), validateBody(s.updateProfileSchema), c.updateProfile);

export default r;
