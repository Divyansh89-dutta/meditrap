import { Router } from "express";
import * as c from "../controllers/urgentController.js";
import { authorize } from "../middlewares/authorize.js";
import { validateBody, validateQuery } from "../middlewares/validate.js";
import { chatQuery } from "../validators/business.js";
import { messageSchema } from "../validators/schemas.js";

const r = Router({ mergeParams: true });
r.get("/", authorize("medical_owner", "purchaser", "admin"), validateQuery(chatQuery), c.listUrgentMessages);
r.post("/", authorize("medical_owner", "purchaser"), validateBody(messageSchema), c.sendUrgentMessage);
export default r;
