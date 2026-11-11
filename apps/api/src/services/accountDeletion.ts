import type { Types } from "mongoose";
import { deleteFromCloudinary } from "../config/cloudinary.js";
import { Ad } from "../models/Ad.js";
import { Company } from "../models/Company.js";
import { Demand } from "../models/Demand.js";
import { DemandMessage } from "../models/DemandMessage.js";
import { Medicine } from "../models/Medicine.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { UrgentRequest } from "../models/UrgentRequest.js";
import { UrgentRequestMessage } from "../models/UrgentRequestMessage.js";
import type { Role } from "../models/roles.js";
import type { AccountDoc } from "./accountService.js";
import { bustCatalog } from "./catalogCache.js";
import { logEvent } from "../utils/eventLog.js";

const REF_FIELDS: Record<Role, string[]> = {
  medical_owner: ["drugLicenseImage", "aadharImage", "personalPhoto"],
  admin: [],
  stockist: ["licenseImageUrl", "profileImageUrl"],
  purchaser: ["aadharImage", "photo"],
  staff: ["image", "aadharCard"],
};
const DELETED = "Deleted user";

/**
 * Store-mandated account deletion: removes the account, its identity documents and sessions,
 * and anonymises its name on records other people still need (demands, chats, requests).
 * Payment records are deliberately kept (tax/audit); they hold only ids and amounts.
 */
export async function deleteAccount(account: AccountDoc, role: Role): Promise<void> {
  const id = account._id as Types.ObjectId;
  const raw = account.toObject() as unknown as Record<string, unknown>;

  const refs = REF_FIELDS[role].map((f) => raw[f]).filter((v): v is string => typeof v === "string" && v.includes("."));
  await Promise.allSettled(refs.map((r) => deleteFromCloudinary(r.slice(0, r.lastIndexOf(".")))));

  if (role === "medical_owner") {
    await Promise.all([
      Demand.updateMany({ purchaserId: id }, { purchaserName: DELETED }),
      UrgentRequest.updateMany({ createdBy: id }, { createdByName: DELETED }),
      UrgentRequestMessage.updateMany({ senderId: id }, { senderName: DELETED }),
      DemandMessage.updateMany({ senderId: id }, { senderName: DELETED }),
    ]);
  } else if (role === "purchaser") {
    await Promise.all([
      UrgentRequest.updateMany({ acceptedBy: id }, { acceptedByName: DELETED }),
      UrgentRequestMessage.updateMany({ senderId: id }, { senderName: DELETED }),
    ]);
  } else if (role === "stockist") {
    const ads = await Ad.find({ stockistId: id }).select("mediaUrl mediaType").lean();
    await Promise.allSettled(ads.map((a) => deleteFromCloudinary(a.mediaUrl.slice(0, a.mediaUrl.lastIndexOf(".")), a.mediaType)));
    await Promise.all([
      Ad.deleteMany({ stockistId: id }),
      Medicine.updateMany({ stockists: id }, { $pull: { stockists: id } }),
      Company.updateMany({ stockists: id }, { $pull: { stockists: id } }),
      DemandMessage.updateMany({ senderId: id }, { senderName: DELETED }),
    ]);
    bustCatalog();
  }

  await RefreshToken.deleteMany({ userId: id });
  await account.deleteOne();
  logEvent(id, role === "stockist" ? "Stockist" : role === "purchaser" ? "Purchaser" : role === "staff" ? "Staff" : "User", "account_deleted", { role });
}
