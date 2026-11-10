import { Router } from "express";
import * as c from "../controllers/demandController.js";
import { authorize } from "../middlewares/authorize.js";
import { validateBody, validateParams, validateQuery } from "../middlewares/validate.js";
import * as b from "../validators/business.js";
import { createDemandSchema, idParams } from "../validators/schemas.js";
import demandChat from "./demandChat.js";

const r = Router();

r.post("/", authorize("medical_owner"), validateBody(createDemandSchema), c.createDemand);
r.get("/", authorize("medical_owner", "stockist", "admin"), validateQuery(b.demandListQuery), c.listDemands);
r.patch("/supplier/:supplierDemandId/status", authorize("stockist"), validateParams(b.supplierDemandParams), validateBody(b.supplierStatusSchema), c.updateSupplierStatus);
r.use("/:demandId/messages", validateParams(b.demandIdParams), demandChat);
r.get("/:id", authorize("medical_owner", "stockist", "admin"), validateParams(idParams), c.getDemand);

export default r;
