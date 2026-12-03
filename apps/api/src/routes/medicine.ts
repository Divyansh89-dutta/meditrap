import { cacheControl } from "../utils/cacheHeaders.js";
import { Router } from "express";
import * as c from "../controllers/catalogController.js";
import { isAdmin } from "../middlewares/authorize.js";
import { validateBody, validateParams, validateQuery } from "../middlewares/validate.js";
import { medicineListQuery, updateMedicineSchema } from "../validators/business.js";
import { createMedicineSchema, idParams } from "../validators/schemas.js";

const r = Router();
r.get("/", cacheControl(60), validateQuery(medicineListQuery), c.listMedicines);
r.post("/", isAdmin, validateBody(createMedicineSchema), c.createMedicine);
r.put("/:id", isAdmin, validateParams(idParams), validateBody(updateMedicineSchema), c.updateMedicine);
r.delete("/:id", isAdmin, validateParams(idParams), c.deleteMedicine);
export default r;
