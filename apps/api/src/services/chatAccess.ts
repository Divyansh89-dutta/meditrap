import { Demand } from "../models/Demand.js";
import type { AuthPrincipal } from "../models/roles.js";
import { SupplierDemand } from "../models/SupplierDemand.js";
import { UrgentRequest } from "../models/UrgentRequest.js";
import { badRequest, forbidden, notFound } from "../utils/errors.js";

const same = (a: unknown, b: unknown) => a != null && b != null && String(a) === String(b);

/**
 * Who may read/write a chat. Shared by the REST controllers and the WebSocket `join`, so the two can never disagree.
 * A demand chat is one thread per pharmacy <-> stockist pair (a SupplierDemand), not one per demand.
 */
export async function resolveDemandThread(u: AuthPrincipal, demandId: string, stockistId: string | undefined, write: boolean) {
  // REST enforces this with authorize() on the route; the WebSocket has no route, so the rule lives here too.
  if (u.role !== "medical_owner" && u.role !== "stockist" && u.role !== "admin") throw forbidden("Not allowed in demand chats");
  if (u.role === "admin" && write) throw forbidden("Admins can read but not post in demand chats");
  if (u.role === "stockist") {
    const sd = await SupplierDemand.findOne({ originalDemandId: demandId, stockistId: u._id });
    if (!sd) throw notFound("Chat not found");
    return sd;
  }
  if (u.role === "medical_owner") {
    if (!(await Demand.exists({ _id: demandId, purchaserId: u._id }))) throw notFound("Chat not found");
  }
  // owner (own demand, checked above) or admin: needs to say which stockist's thread
  if (!stockistId) throw badRequest("stockistId is required");
  const sd = await SupplierDemand.findOne({ originalDemandId: demandId, stockistId });
  if (!sd) throw notFound("Chat not found");
  return sd;
}

/** Urgent chat: the requester and the purchaser who accepted. Admins read only. Writes only while accepted. */
export async function loadUrgentThread(u: AuthPrincipal, id: string, write: boolean) {
  const doc = await UrgentRequest.findById(id);
  const participant = doc && (same(doc.createdBy, u._id) || same(doc.acceptedBy, u._id));
  if (!doc || !(participant || (u.role === "admin" && !write))) throw notFound("Chat not found");
  if (write && doc.status !== "accepted") throw badRequest("Chat is open only while a request is accepted");
  return doc;
}
