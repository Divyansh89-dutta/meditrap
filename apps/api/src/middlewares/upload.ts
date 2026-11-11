import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { badRequest, HttpError } from "../utils/errors.js";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 20 * 1024 * 1024; // ad clips are short; uploads are buffered in memory, so keep this modest

const IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const VIDEO_MIME = new Set(["video/mp4", "video/quicktime"]);

type Kind = "image" | "video";

/** Content sniffing: never trust the client-supplied mimetype alone. */
function sniff(b: Buffer): Kind | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image"; // jpeg
  if (b[0] === 0x89 && b.toString("latin1", 1, 4) === "PNG") return "image";
  if (b.toString("latin1", 0, 4) === "GIF8") return "image";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image";
  if (b.toString("latin1", 4, 8) === "ftyp") return "video"; // mp4 / mov
  return null;
}

const make = (allowVideo: boolean, maxBytes: number) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 4, fields: 30 },
    fileFilter: (_req, file, cb) => {
      const ok = IMAGE_MIME.has(file.mimetype) || (allowVideo && VIDEO_MIME.has(file.mimetype));
      if (ok) return cb(null, true);
      cb(badRequest(allowVideo ? "Only images (jpeg, png, webp, gif) and videos (mp4, mov) are allowed" : "Only images (jpeg, png, webp, gif) are allowed"));
    },
  });

export const imageUpload = make(false, MAX_IMAGE_BYTES);
export const adUpload = make(true, MAX_VIDEO_BYTES);

type FilesMap = Record<string, Express.Multer.File[]>;

export function collectFiles(req: Request): Express.Multer.File[] {
  const out: Express.Multer.File[] = [];
  if (req.file) out.push(req.file);
  if (Array.isArray(req.files)) out.push(...req.files);
  else if (req.files) Object.values(req.files as FilesMap).forEach((f) => out.push(...f));
  return out;
}

export const getUploadedFile = (req: Request, field: string): Express.Multer.File | undefined =>
  (req.files as FilesMap | undefined)?.[field]?.[0];

/** Verifies real file content and the per-kind size cap. */
export function validateUploadedFiles(req: Request, _res: Response, next: NextFunction) {
  for (const f of collectFiles(req)) {
    const kind = sniff(f.buffer);
    if (!kind) throw badRequest(`"${f.fieldname}" is not a valid image or video`);
    if (kind === "image" && f.size > MAX_IMAGE_BYTES) throw badRequest(`"${f.fieldname}" exceeds the 5MB image limit`);
    if (kind === "video" && f.size > MAX_VIDEO_BYTES) throw badRequest(`"${f.fieldname}" exceeds the 20MB video limit`);
    if (kind === "video" && !VIDEO_MIME.has(f.mimetype)) throw badRequest(`"${f.fieldname}" content does not match its type`);
  }
  next();
}

/** Maps multer errors to 400s (kept explicit so route chains read like the spec). */
export function handleUploadError(err: unknown, _req: Request, _res: Response, next: NextFunction) {
  if (!(err instanceof multer.MulterError)) return next(err);
  const msg =
    err.code === "LIMIT_FILE_SIZE" ? "File too large" :
    err.code === "LIMIT_FILE_COUNT" ? "Too many files" :
    err.code === "LIMIT_UNEXPECTED_FILE" ? `Unexpected file field "${err.field ?? ""}"` : `Upload error: ${err.message}`;
  next(badRequest(msg));
}

/** Memory storage leaves nothing on disk; just drop buffers once the response is sent. */
export function cleanupUploads(req: Request, res: Response, next: NextFunction) {
  res.on("finish", () => {
    for (const f of collectFiles(req)) (f as { buffer?: Buffer }).buffer = undefined;
  });
  next();
}

let uploadsInFlight = 0;
/**
 * Uploads are held in memory while they stream to Cloudinary. Refuse new ones (503) when `max` are already running,
 * so a burst of large videos cannot exhaust a small instance.
 */
export function limitConcurrentUploads(max = 3) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (uploadsInFlight >= max) throw new HttpError(503, "The server is busy processing uploads. Please try again in a moment.", "busy");
    uploadsInFlight++;
    let released = false;
    const release = () => { if (!released) { released = true; uploadsInFlight--; } };
    res.on("finish", release);
    res.on("close", release);
    next();
  };
}
