import { cacheControl } from "../utils/cacheHeaders.js";
import { Router } from "express";
import * as c from "../controllers/catalogController.js";
import { isAdmin } from "../middlewares/authorize.js";
import { validateBody, validateParams, validateQuery } from "../middlewares/validate.js";
import { companyListQuery, updateCompanySchema } from "../validators/business.js";
import { createCompanySchema, idParams } from "../validators/schemas.js";

const r = Router();
r.get("/", cacheControl(120), validateQuery(companyListQuery), c.listCompanies);
r.post("/", isAdmin, validateBody(createCompanySchema), c.createCompany);
r.put("/:id", isAdmin, validateParams(idParams), validateBody(updateCompanySchema), c.updateCompany);
r.delete("/:id", isAdmin, validateParams(idParams), c.deleteCompany);
export default r;
