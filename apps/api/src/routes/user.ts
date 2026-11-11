import { Router } from "express";
import * as c from "../controllers/userController.js";
import { validateBody } from "../middlewares/validate.js";
import { deleteAccountSchema, pushTokenSchema } from "../validators/business.js";

/** Mounted behind `authenticate` only: unpaid users must still reach their profile and delete their account. */
const r = Router();
r.get("/profile", c.getProfile);
r.put("/profile", c.updateProfile);
r.post("/push-token", validateBody(pushTokenSchema), c.registerPushToken);
r.delete("/push-token", validateBody(pushTokenSchema), c.removePushToken);
r.delete("/account", validateBody(deleteAccountSchema), c.removeAccount);
export default r;
