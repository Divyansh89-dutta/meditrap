/** Shapes returned by the Meditrap API (apps/api). Only what the app reads is typed. */
export type Role = "medical_owner" | "admin" | "stockist" | "purchaser" | "staff";
export type AccountStatus = "pending_payment" | "pending_admin_verification" | "active" | "rejected";

/** What the app should show next for a signed-in account. */
export type Gate = "none" | "payment" | "verification";

export interface AccessInfo {
  accountStatus: AccountStatus;
  paymentStatus: "unpaid" | "paid" | "failed";
  subscriptionPlan: "monthly" | "quarterly" | "yearly" | null;
  subscriptionEndDate: string | null;
  /** Who the current time came from: decides whether "Manage" opens the store or the plans screen. */
  billingProvider?: "razorpay" | "app_store" | "play_store" | null;
  autoRenews?: boolean;
  trial: { active: boolean; endDate: string | null; daysRemaining: number };
}

/** Union of the four account collections; fields differ per role, so everything but the id is optional. */
export interface AccountUser {
  _id: string;
  email?: string;
  // pharmacy
  medicalName?: string;
  ownerName?: string;
  hasPurchasingCard?: boolean;
  // purchaser / staff
  fullName?: string;
  // stockist
  name?: string;
  contactPerson?: string;
  phone?: string;
  // staff
  workForName?: string;
  workForType?: "stockist" | "medical";
  currentWorkingPlace?: string;
  // stockist profile
  address?: { street?: string; city?: string; state?: string; pincode?: string };
  medicines?: string[];
  companyNames?: string[];
  // shared
  role?: string;
  createdAt?: string;
}

export interface SessionResponse {
  success: true;
  accessToken: string;
  refreshToken: string;
  user: AccountUser;
  role?: Role;
  access?: AccessInfo;
}

export interface Paged<T> {
  success: true;
  data: T[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface Plan {
  key: "monthly" | "quarterly" | "yearly";
  label: string;
  /** paise */
  amount: number;
  durationInDays: number;
}

export interface OrderResponse {
  success: true;
  orderId: string;
  amount: number;
  currency: string;
  keyId: string;
  plan: Plan;
}

export interface Workplace { _id: string; name: string; city?: string }

export const displayName = (u: AccountUser | null | undefined): string =>
  u?.medicalName ?? u?.fullName ?? u?.name ?? u?.ownerName ?? u?.email ?? "Account";

// ---------------------------------------------------------------- business records
export type SupplierStatus = "pending" | "sent" | "accepted" | "dispatched" | "completed" | "rejected";
export type UrgentStatus = "pending" | "accepted" | "completed" | "cancelled";

export interface DemandLine {
  name: string;
  qty: number;
  matchedMedicineName?: string | null;
  assignedStockistNames: string[];
  assignedStockistIds: string[];
  status: "unmatched" | "matched" | "assigned";
}
export interface Demand { _id: string; purchaserName?: string; lines: DemandLine[]; note?: string; createdAt: string }

export interface StockistRef { _id: string; name: string; contactPerson?: string; phone?: string; address?: { city?: string; state?: string } }
export interface SupplierDemand {
  _id: string;
  stockistId: string | StockistRef;
  originalDemandId: string | { _id: string; purchaserName?: string; note?: string; createdAt: string };
  items: { name: string; qty: number }[];
  status: SupplierStatus;
  createdAt: string;
  acceptedAt?: string | null;
  dispatchedAt?: string | null;
  completedAt?: string | null;
}
export interface DemandDetail extends Demand { supplierDemands: SupplierDemand[] }
export interface StockistDemandDetail { _id: string; purchaserName?: string; note?: string; createdAt: string; supplierDemand: SupplierDemand }

export interface UrgentRequest {
  _id: string;
  createdByName?: string;
  items: { name: string; quantity: number; description?: string | null }[];
  urgencyNote?: string | null;
  status: UrgentStatus;
  acceptedByName?: string | null;
  acceptedAt?: string | null;
  createdAt: string;
}

export interface ChatMessage {
  _id: string;
  text: string;
  senderRole: "medical_owner" | "stockist" | "purchaser" | "system";
  senderId?: string | null;
  senderName?: string;
  createdAt: string;
  pending?: boolean;
}

export interface Medicine { _id: string; name: string; genericName?: string; manufacturer?: string; price?: number; category?: string; company?: string; companyName?: string; stockists: string[]; stockistNames: string[]; active: boolean }
export interface Company { _id: string; name: string; description?: string; active: boolean; stockistNames: string[] }
export interface StockistRecord {
  _id: string; name: string; contactPerson?: string; phone?: string; email?: string; status?: "processing" | "approved" | "declined";
  address?: { street?: string; city?: string; state?: string; pincode?: string }; medicines?: string[]; companyNames?: string[]; licenseNumber?: string; createdAt?: string;
}
export interface StaffRecord { _id: string; fullName: string; contact?: string; email?: string; workForType: "stockist" | "medical"; workForName: string; approvalStatus: "pending" | "approved" | "declined"; createdAt: string }
export interface PurchaserRecord { _id: string; fullName: string; email?: string; contactNo?: string; accountStatus?: AccountStatus; approved?: boolean; createdAt: string }
export interface UserRecord { _id: string; medicalName: string; ownerName: string; email: string; role: "medical_owner" | "admin"; accountStatus: AccountStatus; paymentStatus?: string; approved?: boolean; subscriptionPlan?: string | null; subscriptionEndDate?: string | null; createdAt: string }
export interface PendingVerification { _id: string; model: "user" | "purchaser"; medicalName?: string; ownerName?: string; fullName?: string; email: string; subscriptionPlan?: string; planAmount?: number; paidAt?: string }

export interface Ad { _id: string; title: string; stockistName?: string; mediaType: "image" | "video"; mediaUrl: string; isActive: boolean; expiresAt?: string | null; clickCount: number; impressionCount: number }
export interface Announcement { _id: string; title: string; message: string; targetRoles: Role[]; isActive: boolean; isRead?: boolean; createdAt: string }

export interface AdminDashboard {
  users: { medicalOwners: number; purchasers: number; pendingVerification: number; activeSubscriptions: number };
  stockists: { approved: number; pending: number };
  staff: { pending: number };
  demands: { total: number };
  urgentRequests: { pending: number; open: number };
  ads: { active: number };
  revenue: { totalPaise: number };
}
export interface ReportRow { month: string; medicalOwners: number; purchasers: number; stockists: number; demands: number; urgentRequests: number; payments: number; revenuePaise: number }
