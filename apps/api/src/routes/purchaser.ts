import { Router } from "express";
import * as c from "../controllers/peopleController.js";
import { authorize, isAdmin } from "../middlewares/authorize.js";
import { validateParams, validateQuery } from "../middlewares/validate.js";
import { purchaserListQuery } from "../validators/business.js";
import { idParams } from "../validators/schemas.js";

const r = Router();
const id = validateParams(idParams);

r.get("/", authorize("admin", "medical_owner"), validateQuery(purchaserListQuery), c.listPurchasers);
r.patch("/:id/approve", isAdmin, id, c.approvePurchaser);
r.patch("/:id/decline", isAdmin, id, c.declinePurchaser);
r.delete("/:id", isAdmin, id, c.deletePurchaser);
export default r;
