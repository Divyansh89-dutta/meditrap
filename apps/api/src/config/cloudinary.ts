import { v2 as cloudinary } from "cloudinary";
import { env, need } from "./env.js";

let configured = false;
export function getCloudinary() {
  if (!configured) {
    cloudinary.config({
      cloud_name: need("CLOUDINARY_CLOUD_NAME"),
      api_key: need("CLOUDINARY_API_KEY"),
      api_secret: need("CLOUDINARY_API_SECRET"),
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
}

export interface UploadedFile {
  /** `public_id.format` — opaque reference stored in the DB. Never a public URL. */
  ref: string;
  publicId: string;
  bytes: number;
  resourceType: "image" | "video";
}

/**
 * Uploads a buffer as an `authenticated` asset (not reachable without a signed
 * URL). Used for every identity/licence document and ad media.
 */
export function uploadToCloudinary(
  buffer: Buffer,
  folder: string,
  resourceType: "image" | "video" = "image",
): Promise<UploadedFile> {
  const c = getCloudinary();
  return new Promise((resolve, reject) => {
    const stream = c.uploader.upload_stream(
      { folder: `meditrap/${env.NODE_ENV}/${folder}`, type: "authenticated", resource_type: resourceType },
      (err, res) => {
        if (err || !res) return reject(err ?? new Error("Cloudinary upload failed"));
        resolve({
          ref: `${res.public_id}.${res.format}`,
          publicId: res.public_id,
          bytes: res.bytes,
          resourceType,
        });
      },
    );
    stream.end(buffer);
  });
}

export async function deleteFromCloudinary(publicId: string, resourceType: "image" | "video" = "image") {
  await getCloudinary().uploader.destroy(publicId, { type: "authenticated", resource_type: resourceType });
}
