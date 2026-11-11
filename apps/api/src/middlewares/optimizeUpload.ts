import type { NextFunction, Request, Response } from "express";
import { badRequest } from "../utils/errors.js";
import { optimizeAdMedia, optimizeDocumentScan, optimizeImage, optimizeProfilePhoto } from "../services/imageOptimizer.js";
import { collectFiles } from "./upload.js";

const DOCUMENT_FIELDS = new Set(["drugLicenseImage", "aadharImage", "aadharCard", "licenseImage"]);
const PROFILE_FIELDS = new Set(["photo", "image", "profileImage", "personalPhoto", "profilePhoto"]); // `image` = staff signup photo
const AD_FIELDS = new Set(["media", "adImage"]);

const presetFor = (field: string) =>
  DOCUMENT_FIELDS.has(field) ? optimizeDocumentScan : PROFILE_FIELDS.has(field) ? optimizeProfilePhoto : AD_FIELDS.has(field) ? optimizeAdMedia : optimizeImage;

/**
 * Re-encodes every uploaded image before it reaches Cloudinary (smaller, EXIF/GPS stripped). Videos pass through.
 * Mount after `validateUploadedFiles`, so the content is already known to be a real image or video.
 */
export async function optimizeUpload(req: Request, res: Response, next: NextFunction) {
  try {
    let before = 0;
    let after = 0;
    for (const f of collectFiles(req)) {
      if (!f.mimetype.startsWith("image/")) continue;
      before += f.buffer.length;
      const o = await presetFor(f.fieldname)(f.buffer).catch(() => {
        throw badRequest(`"${f.fieldname}" could not be read as an image`);
      });
      f.buffer = o.buffer;
      f.size = o.buffer.length;
      f.mimetype = o.mimetype;
      after += f.size;
    }
    if (before) {
      res.setHeader("X-Original-Size", before);
      res.setHeader("X-Optimized-Size", after);
    }
    next();
  } catch (e) {
    next(e);
  }
}
