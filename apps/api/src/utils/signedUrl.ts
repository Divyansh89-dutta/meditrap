import { getCloudinary } from "../config/cloudinary.js";

const DEFAULT_TTL_SECONDS = 5 * 60;

/**
 * Time-limited download URL for a private (authenticated) Cloudinary asset.
 * `ref` is the `public_id.format` string stored in the DB. Never persist or log the result.
 */
export function generateSignedUrl(
  ref: string | null | undefined,
  opts: { ttlSeconds?: number; resourceType?: "image" | "video" } = {},
): string | null {
  if (!ref) return null;
  const dot = ref.lastIndexOf(".");
  if (dot <= 0) return null;
  const publicId = ref.slice(0, dot);
  const format = ref.slice(dot + 1);
  return getCloudinary().utils.private_download_url(publicId, format, {
    type: "authenticated",
    resource_type: opts.resourceType ?? "image",
    expires_at: Math.floor(Date.now() / 1000) + (opts.ttlSeconds ?? DEFAULT_TTL_SECONDS),
  });
}
