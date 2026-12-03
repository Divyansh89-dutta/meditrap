import { cacheControl } from "../utils/cacheHeaders.js";
import { Router } from "express";
import * as c from "../controllers/stockistController.js";
import { authorize, isAdmin } from "../middlewares/authorize.js";
import { validateBody, validateParams, validateQuery } from "../middlewares/validate.js";
import { stockistListQuery, updateStockistSchema } from "../validators/business.js";
import { idParams, stockistSignupSchema } from "../validators/schemas.js";

const r = Router();
const id = validateParams(idParams);

r.get("/", cacheControl(60), validateQuery(stockistListQuery), c.listStockists);
r.post("/", isAdmin, validateBody(stockistSignupSchema), c.createStockist);
r.get("/:id", id, c.getStockist);
r.put("/:id", authorize("admin", "stockist"), id, validateBody(updateStockistSchema), c.updateStockist);
r.patch("/:id/approve", isAdmin, id, c.approveStockist);
r.patch("/:id/decline", isAdmin, id, c.declineStockist);
r.delete("/:id", isAdmin, id, c.deleteStockist);
export default r;
