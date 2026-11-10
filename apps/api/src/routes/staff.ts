import { Router } from "express";
import * as c from "../controllers/peopleController.js";
import { authorize, isAdmin } from "../middlewares/authorize.js";
import { validateParams, validateQuery } from "../middlewares/validate.js";
import { staffListQuery } from "../validators/business.js";
import { idParams } from "../validators/schemas.js";

const r = Router();
const id = validateParams(idParams);
const decider = authorize("admin", "stockist", "medical_owner");

r.get("/", decider, validateQuery(staffListQuery), c.listStaff);
r.patch("/:id/approve", decider, id, c.approveStaff);
r.patch("/:id/decline", decider, id, c.declineStaff);
r.delete("/:id", isAdmin, id, c.deleteStaff);
export default r;
