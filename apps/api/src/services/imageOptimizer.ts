import sharp from "sharp";

export interface OptimizeOptions {
  maxWidth: number;
  maxHeight: number;
  quality: number;
  format: "webp" | "jpeg";
}
export interface OptimizedImage {
  buffer: Buffer;
  format: "webp" | "jpeg";
  mimetype: "image/webp" | "image/jpeg";
  width: number;
  height: number;
}

const DEFAULTS: OptimizeOptions = { maxWidth: 1920, maxHeight: 1920, quality: 80, format: "webp" };

/**
 * Auto-rotate (EXIF), shrink to fit (never upscale), re-encode, and drop all metadata (GPS, camera model, ...).
 * sharp strips metadata by default; `.rotate()` bakes the orientation into the pixels first, so nothing is lost.
 */
export async function optimizeImage(input: Buffer, options: Partial<OptimizeOptions> = {}): Promise<OptimizedImage> {
  const o = { ...DEFAULTS, ...options };
  // `animated` keeps GIF/animated-WebP ads moving; limitInputPixels guards against decompression bombs.
  let img = sharp(input, { animated: o.format === "webp", limitInputPixels: 50_000_000 })
    .rotate()
    .resize({ width: o.maxWidth, height: o.maxHeight, fit: "inside", withoutEnlargement: true });
  img = o.format === "webp" ? img.webp({ quality: o.quality }) : img.jpeg({ quality: o.quality, mozjpeg: true });
  const { data, info } = await img.toBuffer({ resolveWithObject: true });
  return { buffer: data, format: o.format, mimetype: o.format === "webp" ? "image/webp" : "image/jpeg", width: info.width, height: info.height };
}

export const optimizeProfilePhoto = (b: Buffer) => optimizeImage(b, { maxWidth: 512, maxHeight: 512, quality: 85 });
/** Identity/licence scans get zoomed in during verification: keep them large and high quality. */
export const optimizeDocumentScan = (b: Buffer) => optimizeImage(b, { maxWidth: 2048, maxHeight: 2048, quality: 90, format: "jpeg" });
export const optimizeAdMedia = (b: Buffer) => optimizeImage(b, { maxWidth: 1080, maxHeight: 1080, quality: 80 });
