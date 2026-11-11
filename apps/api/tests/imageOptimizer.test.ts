import { jest } from "@jest/globals";
import request from "supertest";
import sharp from "sharp";
import { check, loadApp, pw, startDb, stopDb } from "./helpers.js";

const sent: { folder: string; buf: Buffer }[] = [];
jest.unstable_mockModule("../src/config/cloudinary.js", () => ({
  uploadToCloudinary: async (buf: Buffer, folder: string) => {
    sent.push({ folder, buf });
    return { ref: `meditrap/test/${folder}/${sent.length}.webp`, publicId: `meditrap/test/${folder}/${sent.length}`, bytes: buf.length, resourceType: "image" };
  },
  deleteFromCloudinary: async () => undefined,
  getCloudinary: () => ({ utils: { private_download_url: () => "https://x" } }),
}));
const { optimizeAdMedia, optimizeDocumentScan, optimizeImage, optimizeProfilePhoto } = await import("../src/services/imageOptimizer.js");

beforeAll(startDb);
afterAll(stopDb);

/** Photo-like test image (random blocks, upscaled) with EXIF: GPS position, camera model, orientation flag. */
const photo = (w: number, h: number, orientation = 1) =>
  sharp(Buffer.alloc(120 * 120 * 3).map(() => Math.floor(Math.random() * 256)), { raw: { width: 120, height: 120, channels: 3 } })
    .resize(w, h, { fit: "fill", kernel: "cubic" })
    .jpeg({ quality: 92 })
    .withMetadata({ orientation, exif: { IFD0: { Make: "SecretCam" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "19/1 4/1 0/1" } } })
    .toBuffer();

describe("imageOptimizer", () => {
  it("shrinks to fit, converts to webp, strips GPS/camera EXIF, smaller than the input", async () => {
    const input = await photo(3000, 2000);
    check("fixture really carries EXIF (else the strip check proves nothing)", (await sharp(input).metadata()).exif?.toString("latin1").includes("SecretCam"));
    const o = await optimizeImage(input);
    const m = await sharp(o.buffer).metadata();
    check("webp", m.format === "webp" && o.mimetype === "image/webp", m);
    check("fits 1920, ratio kept", o.width === 1920 && o.height === 1280, o);
    check("no EXIF at all (GPS, make)", !m.exif, m.exif?.length);
    check("smaller", o.buffer.length < input.length, [o.buffer.length, input.length]);
  });

  it("applies the EXIF orientation to the pixels (so dropping the tag is safe)", async () => {
    const o = await optimizeImage(await photo(400, 200, 6)); // 6 = rotate 90° clockwise
    check("400x200 with orientation 6 comes out 200x400", o.width === 200 && o.height === 400, o);
  });

  it("never upscales", async () => {
    const o = await optimizeImage(await photo(100, 80));
    check("stays 100x80", o.width === 100 && o.height === 80, o);
  });

  it("presets: profile 512 webp, document 2048 jpeg, ad 1080 webp", async () => {
    const big = await photo(4000, 4000);
    const [p, d, a] = await Promise.all([optimizeProfilePhoto(big), optimizeDocumentScan(big), optimizeAdMedia(big)]);
    check("profile", p.width === 512 && p.format === "webp");
    check("document keeps detail, stays jpeg", d.width === 2048 && d.format === "jpeg" && d.mimetype === "image/jpeg" && (await sharp(d.buffer).metadata()).format === "jpeg");
    check("ad", a.width === 1080 && a.format === "webp");
  });

  it("rejects bytes that only look like an image", async () => {
    await expect(optimizeImage(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]))).rejects.toThrow();
  });
});

describe("optimizeUpload on the real signup route", () => {
  it("what reaches Cloudinary is the optimized, metadata-free image; headers show the saving", async () => {
    const app = await loadApp();
    const big = await photo(3000, 3000);
    const r = await request(app)
      .post("/api/auth/purchaser-signup")
      .field({ fullName: "Ravi K", email: "ravi@x.com", contactNo: "9876543211", address: "5 High Street", aadharNo: "123412341234", password: pw })
      .attach("aadharImage", big, { filename: "a.jpg", contentType: "image/jpeg" })
      .attach("photo", big, { filename: "p.jpg", contentType: "image/jpeg" });
    check("signup ok", r.status === 201, r.body);
    const doc = sent.find((s) => s.folder === "purchasers" && sent.indexOf(s) === 0)!;
    const photoUp = sent[1]!;
    const dm = await sharp(doc.buf).metadata();
    const pm = await sharp(photoUp.buf).metadata();
    check("document: jpeg ≤2048, no EXIF", dm.format === "jpeg" && dm.width === 2048 && !dm.exif, dm);
    check("profile photo: webp ≤512, no EXIF", pm.format === "webp" && pm.width === 512 && !pm.exif, pm);
    check("size headers", Number(r.headers["x-optimized-size"]) > 0 && Number(r.headers["x-optimized-size"]) < Number(r.headers["x-original-size"]), r.headers);
  });

  it("an upload that is not a decodable image is a 400, not a 500", async () => {
    const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
    const r = await request(await loadApp())
      .post("/api/auth/signup")
      .field({ medicalName: "X Pharmacy", ownerName: "Asha", address: "12 Main Street", email: "bad@x.com", contactNo: "9876543212", drugLicenseNo: "MH-9999", password: pw })
      .attach("drugLicenseImage", fake, { filename: "l.jpg", contentType: "image/jpeg" });
    check("400", r.status === 400 && /could not be read/.test(r.body.message), r.body);
  });
});
