import { Router } from "express";
import * as c from "../controllers/announcementController.js";
import { isAdmin } from "../middlewares/authorize.js";
import { validateBody, validateParams, validateQuery } from "../middlewares/validate.js";
import { announcementListQuery } from "../validators/business.js";
import { createAnnouncementSchema, idParams } from "../validators/schemas.js";

const r = Router();
const id = validateParams(idParams);

r.post("/", isAdmin, validateBody(createAnnouncementSchema), c.createAnnouncement);
r.get("/", validateQuery(announcementListQuery), c.listAnnouncements);
r.patch("/:id/read", id, c.markRead);
r.delete("/:id", isAdmin, id, c.deleteAnnouncement);
export default r;
