import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { PLAN_KEYS } from "../config/subscriptionPlans.js";
import { ROLES } from "../models/roles.js";

// ---------- primitives ----------
const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);
export const email = z.string().trim().toLowerCase().email().max(120);
export const password = z.string().min(8, "Password must be at least 8 characters").max(128, "Password is too long");
export const phone = z.string().trim().regex(/^[0-9+\-\s()]{7,20}$/, "Invalid phone number");
export const objectId = z.string().refine(isValidObjectId, "Invalid id");
/** multipart booleans arrive as "true"/"false" strings */
const boolish = z.union([z.boolean(), z.enum(["true", "false"]).transform((v) => v === "true")]);

export const idParams = z.object({ id: objectId });
export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});

// ---------- auth ----------
export const signupSchema = z.object({
  medicalName: trimmed(2, 100),
  ownerName: trimmed(2, 50),
  address: trimmed(5, 200),
  email,
  contactNo: phone,
  drugLicenseNo: trimmed(4, 40),
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
  role: z.enum(ROLES),
});

export const refreshSchema = z.object({ refreshToken: z.string().min(20) });
export const logoutSchema = z.object({ refreshToken: z.string().min(20), all: boolish.optional() });

export const forgotPasswordSchema = z.object({ email, role: z.enum(ROLES) });
export const resetPasswordSchema = z.object({ token: z.string().min(20), role: z.enum(ROLES), newPassword: password });
export const resetPasswordByParamSchema = z.object({ role: z.enum(ROLES), newPassword: password });
export const resetTokenParams = z.object({ token: z.string().min(20) });

export const purchaserSignupSchema = z.object({
  fullName: trimmed(2, 100),
  email,
  password,
  address: trimmed(5, 200),
  contactNo: phone,
});

export const staffSignupSchema = z.object({
  fullName: trimmed(2, 120),
  contact: phone,
  email,
  password,
  address: z.string().trim().max(200).optional(),
  workForType: z.enum(["stockist", "medical"]),
  workForId: objectId,
  currentWorkingPlace: z.string().trim().max(200).optional(),
  isFresher: boolish.optional(),
});

export const stockistSignupSchema = z.object({
  name: trimmed(2, 120),
  contactPerson: z.string().trim().max(120).optional(),
  phone,
  email,
  password,
  licenseNumber: trimmed(4, 60),
  street: z.string().trim().max(200).optional(),
  city: trimmed(2, 120),
  state: trimmed(2, 120),
  pincode: z.string().trim().regex(/^[0-9]{4,10}$/, "Invalid pincode").optional(),
});

export const updateProfileSchema = z
  .object({
    medicalName: trimmed(2, 100).optional(),
    ownerName: trimmed(2, 50).optional(),
    address: trimmed(5, 200).optional(),
    contactNo: phone.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");

export const workplaceQuery = z.object({
  type: z.enum(["stockist", "medical"]).default("medical"),
  q: z.string().trim().min(2, "Type at least 2 characters").max(60),
});

// ---------- demand / urgent ----------
export const createDemandSchema = z.object({
  lines: z
    .array(
      z.object({
        name: trimmed(1, 200),
        qty: z.coerce.number().int().min(1).max(100_000).default(1),
        medicineId: objectId.optional(),
      }),
    )
    .min(1)
    .max(100),
  note: z.string().trim().max(500).optional(),
});

export const createUrgentRequestSchema = z.object({
  items: z
    .array(
      z.object({
        name: trimmed(1, 200),
        quantity: z.coerce.number().int().min(1).max(100_000).default(1),
        description: z.string().trim().max(500).optional(),
      }),
    )
    .min(1)
    .max(50),
  urgencyNote: z.string().trim().max(500).optional(),
});

export const messageSchema = z.object({ text: trimmed(1, 1000) });

// ---------- payments ----------
export const createOrderSchema = z.object({ planKey: z.enum(PLAN_KEYS) });
export const verifyPaymentSchema = z.object({
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_signature: z.string().regex(/^[0-9a-f]{64}$/i, "Invalid signature"),
});

// ---------- admin content ----------
export const createAdSchema = z.object({
  title: trimmed(1, 200),
  stockistId: objectId.optional(), // required for admin, ignored for stockists (uses own id)
  expiresAt: z.coerce.date().optional(),
});

export const createAnnouncementSchema = z.object({
  title: trimmed(1, 200),
  message: trimmed(1, 1000),
  targetRoles: z.array(z.enum(ROLES)).min(1).optional(),
});

export const createCompanySchema = z.object({
  name: trimmed(2, 120),
  description: z.string().trim().max(500).optional(),
  active: z.boolean().optional(),
  stockists: z.array(objectId).optional(),
});

export const createMedicineSchema = z.object({
  name: trimmed(2, 120),
  genericName: z.string().trim().max(120).optional(),
  manufacturer: z.string().trim().max(120).optional(),
  price: z.coerce.number().nonnegative().optional(),
  category: z.string().trim().max(120).optional(),
  company: objectId.optional(),
  stockists: z.array(objectId).optional(),
});
