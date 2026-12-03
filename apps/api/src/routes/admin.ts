import { cacheControl } from "../utils/cacheHeaders.js";
import { Router } from "express";
import * as c from "../controllers/adminController.js";
import { isAdmin } from "../middlewares/authorize.js";
import { validateBody, validateParams, validateQuery } from "../middlewares/validate.js";
import { adminNoteSchema, adminUsersQuery, docParams, eventLogQuery, reportQuery } from "../validators/business.js";
import { idParams } from "../validators/schemas.js";

const r = Router();
r.use(isAdmin); // whole router is admin-only

r.get("/dashboard", cacheControl(15, { admins: true }), c.dashboard);
r.get("/users", validateQuery(adminUsersQuery), c.listUsers);
r.get("/pending-verifications", c.pendingVerifications);
r.patch("/users/:id/approve", validateParams(idParams), c.approveUser);
r.patch("/users/:id/decline", validateParams(idParams), validateBody(adminNoteSchema), c.declineUser);
r.get("/documents/:model/:id", validateParams(docParams), c.documents);
r.get("/event-log", validateQuery(eventLogQuery), c.eventLog);
r.get("/cumulative-report", validateQuery(reportQuery), c.cumulativeReport);
export default r;
