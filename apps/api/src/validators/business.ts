import { Expo } from "expo-server-sdk";
import { z } from "zod";
import { SUPPLIER_DEMAND_STATUS } from "../models/SupplierDemand.js";
import { URGENT_STATUS } from "../models/UrgentRequest.js";
import { STOCKIST_STATUS } from "../models/Stockist.js";
import { ACCOUNT_STATUS } from "../models/_shared.js";
import { createCompanySchema, createMedicineSchema, messageSchema, objectId, paginationQuery, phone } from "./schemas.js";

const qBool = z.enum(["true", "false"]).transform((v) => v === "true");
const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

// ----- params -----
export const demandIdParams = z.object({ demandId: objectId });
export const supplierDemandParams = z.object({ supplierDemandId: objectId });
export const userIdParams = z.object({ userId: objectId });
export const docParams = z.object({ model: z.enum(["user", "purchaser", "staff", "stockist"]), id: objectId });

// ----- chat -----
export const chatQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  /** Only messages created after this instant (cheap polling). */
  after: z.coerce.date().optional(),
  stockistId: objectId.optional(),
  /** "desc" returns the newest messages first (what a chat screen wants for its first page). */
  order: z.enum(["asc", "desc"]).default("asc"),
});
export const chatSendSchema = messageSchema.extend({ stockistId: objectId.optional() });

// ----- demand / urgent -----
export const demandListQuery = paginationQuery.extend({ status: z.enum(SUPPLIER_DEMAND_STATUS).optional() });
export const supplierStatusSchema = z.object({ status: z.enum(["accepted", "rejected", "dispatched", "completed"]) });
export const urgentListQuery = paginationQuery.extend({ status: z.enum(URGENT_STATUS).optional(), scope: z.enum(["mine"]).optional() });

// ----- catalog -----
export const medicineListQuery = paginationQuery.extend({
  company: objectId.optional(),
  category: z.string().trim().max(120).optional(),
  includeInactive: qBool.optional(),
});
export const updateMedicineSchema = createMedicineSchema.partial().extend({ active: z.boolean().optional() });
export const companyListQuery = paginationQuery.extend({ includeInactive: qBool.optional() });
export const updateCompanySchema = createCompanySchema.partial();

// ----- people -----
export const stockistListQuery = paginationQuery.extend({
  status: z.enum(STOCKIST_STATUS).optional(),
  medicine: z.string().trim().min(2).max(100).optional(),
  city: z.string().trim().max(120).optional(),
});
export const updateStockistSchema = z
  .object({
    // self + admin
    contactPerson: z.string().trim().max(120),
    phone,
    address: z.object({ street: z.string().trim().max(200), city: z.string().trim().max(120), state: z.string().trim().max(120), pincode: z.string().trim().max(12) }).partial(),
    medicines: z.array(trimmed(1, 120)).max(2000),
    // admin only
    name: trimmed(2, 120),
    licenseNumber: trimmed(4, 60),
    companies: z.array(objectId).max(500),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");
export const STOCKIST_SELF_FIELDS = ["contactPerson", "phone", "address", "medicines"] as const;

const approval = z.enum(["pending", "approved", "declined"]);
export const staffListQuery = paginationQuery.extend({ status: approval.optional(), workForType: z.enum(["stockist", "medical"]).optional() });
export const purchaserListQuery = paginationQuery.extend({ accountStatus: z.enum(ACCOUNT_STATUS).optional() });

export const cardRequestSchema = z.object({ stockistIds: z.array(objectId).max(10).optional() });
export const cardListQuery = paginationQuery.extend({ status: z.enum(["pending", "approved", "rejected", "revoked"]).optional() });

// ----- ads / announcements -----
export const adsListQuery = paginationQuery.extend({ stockistId: objectId.optional() });
export const updateAdSchema = z
  .object({ title: trimmed(1, 200), isActive: z.boolean(), expiresAt: z.coerce.date().nullable() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");
export const announcementListQuery = paginationQuery.extend({ unread: qBool.optional() });

// ----- admin -----
export const adminUsersQuery = paginationQuery.extend({
  role: z.enum(["medical_owner", "admin"]).optional(),
  accountStatus: z.enum(ACCOUNT_STATUS).optional(),
  approved: qBool.optional(),
});
export const eventLogQuery = paginationQuery.extend({ userId: objectId.optional(), event: z.string().trim().max(60).optional() });
export const reportQuery = z.object({ months: z.coerce.number().int().min(1).max(24).default(12) });
export const adminNoteSchema = z.object({ note: z.string().trim().max(500).optional() });

// ----- user -----
export const deleteAccountSchema = z.object({ password: z.string().min(1).max(128) });
/** `platform` is accepted for forward compatibility; the token alone identifies the device. */
export const pushTokenSchema = z.object({
  token: z.string().trim().max(200).refine((t) => Expo.isExpoPushToken(t), "Not a valid Expo push token"),
  platform: z.enum(["ios", "android"]).optional(),
});
export const profileSchemas = {
  medical_owner: z
    .object({ medicalName: trimmed(2, 100), ownerName: trimmed(2, 50), address: trimmed(5, 200), contactNo: phone })
    .partial(),
  admin: z.object({}).strict(),
  stockist: updateStockistSchema,
  purchaser: z.object({ fullName: trimmed(2, 100), address: trimmed(5, 200), contactNo: phone }).partial(),
  staff: z.object({ fullName: trimmed(2, 120), contact: phone, address: z.string().trim().max(200), currentWorkingPlace: z.string().trim().max(200) }).partial(),
} as const;
