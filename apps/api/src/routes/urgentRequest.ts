import { Router } from "express";
import * as c from "../controllers/urgentController.js";
import { authorize } from "../middlewares/authorize.js";
import { validateBody, validateParams, validateQuery } from "../middlewares/validate.js";
import { urgentListQuery } from "../validators/business.js";
import { createUrgentRequestSchema, idParams } from "../validators/schemas.js";
import urgentChat from "./urgentRequestChat.js";

const r = Router();
const id = validateParams(idParams);

r.post("/", authorize("medical_owner"), validateBody(createUrgentRequestSchema), c.createUrgent);
r.get("/", authorize("medical_owner", "purchaser", "admin"), validateQuery(urgentListQuery), c.listUrgent);
r.use("/:id/messages", id, urgentChat);
r.get("/:id", authorize("medical_owner", "purchaser", "admin"), id, c.getUrgent);
r.patch("/:id/accept", authorize("purchaser"), id, c.acceptUrgent);
r.patch("/:id/complete", authorize("medical_owner", "purchaser", "admin"), id, c.completeUrgent);
r.patch("/:id/cancel", authorize("medical_owner", "admin"), id, c.cancelUrgent);

export default r;
