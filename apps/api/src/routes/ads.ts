import { cacheControl } from "../utils/cacheHeaders.js";
import { Router } from "express";
import * as c from "../controllers/adsController.js";
import { optimizeUpload } from "../middlewares/optimizeUpload.js";
import { uploadLimiter } from "../middlewares/rateLimiter.js";
import { authorize } from "../middlewares/authorize.js";
import { validateBody, validateParams, validateQuery } from "../middlewares/validate.js";
import { adUpload, cleanupUploads, limitConcurrentUploads, handleUploadError, validateUploadedFiles } from "../middlewares/upload.js";
import { adsListQuery, updateAdSchema } from "../validators/business.js";
import { createAdSchema, idParams } from "../validators/schemas.js";

const r = Router();
const id = validateParams(idParams);
const owner = authorize("admin", "stockist");

r.post("/", owner, uploadLimiter, limitConcurrentUploads(3), cleanupUploads, adUpload.fields([{ name: "media", maxCount: 1 }]), handleUploadError, validateUploadedFiles, optimizeUpload, validateBody(createAdSchema), c.createAd);
r.get("/", cacheControl(60), validateQuery(adsListQuery), c.listAds);
r.patch("/:id", owner, id, validateBody(updateAdSchema), c.updateAd);
r.delete("/:id", owner, id, c.deleteAd);
r.post("/:id/click", id, c.clickAd);
r.post("/:id/impression", id, c.impressionAd);
export default r;
