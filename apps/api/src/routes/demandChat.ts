import { Router } from "express";
import * as c from "../controllers/demandController.js";
import { authorize } from "../middlewares/authorize.js";
import { validateBody, validateQuery } from "../middlewares/validate.js";
import { chatQuery, chatSendSchema } from "../validators/business.js";

// mergeParams: :demandId comes from the parent mount (/api/demand/:demandId/messages)
const r = Router({ mergeParams: true });
r.get("/", authorize("medical_owner", "stockist", "admin"), validateQuery(chatQuery), c.listDemandMessages);
r.post("/", authorize("medical_owner", "stockist"), validateBody(chatSendSchema), c.sendDemandMessage);
export default r;
