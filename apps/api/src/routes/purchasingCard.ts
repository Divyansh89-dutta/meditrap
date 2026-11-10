import { Router } from "express";
import * as c from "../controllers/purchasingCardController.js";
import { authorize, isAdmin } from "../middlewares/authorize.js";
import { validateBody, validateParams, validateQuery } from "../middlewares/validate.js";
import { cardListQuery, cardRequestSchema, userIdParams } from "../validators/business.js";

const r = Router();
const uid = validateParams(userIdParams);

r.post("/request", authorize("medical_owner"), validateBody(cardRequestSchema), c.requestCard);
r.get("/", isAdmin, validateQuery(cardListQuery), c.listCardRequests);
r.post("/:userId/approve", isAdmin, uid, c.approveCard);
r.post("/:userId/revoke", isAdmin, uid, c.revokeCard);
export default r;
