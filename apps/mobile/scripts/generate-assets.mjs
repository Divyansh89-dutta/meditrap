// Generates the app icon set with zero dependencies (software rasteriser + PNG encoder).
// Run: npm run assets   — these are launch placeholders; swap in designed artwork before store submission.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const out = resolve(dirname(fileURLToPath(import.meta.url)), "../assets");
mkdirSync(out, { recursive: true });

// ---------- PNG encoder
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/** Opaque RGB PNG (no alpha channel): App Store Connect rejects a 1024 icon that has one, even if fully opaque. */
function pngRGB(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) for (let c = 0; c < 3; c++) raw[row + 1 + x * 3 + c] = rgba[(y * size + x) * 4 + c];
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// ---------- signed-distance shapes (unit square coordinates, 0..1)
const sdRound = (x, y, cx, cy, hw, hh, r) => {
  const qx = Math.abs(x - cx) - hw + r, qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const sdCircle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;

const TEAL = [13, 148, 136], NAVY = [30, 58, 95], CYAN = [6, 182, 212], WHITE = [255, 255, 255];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Renders `shade(u,v) -> [r,g,b,a(0..1)]` with 3x3 supersampling. */
function render(size, shade) {
  const buf = Buffer.alloc(size * size * 4);
  const N = 3;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < N; sy++) for (let sx = 0; sx < N; sx++) {
        const [cr, cg, cb, ca] = shade((px + (sx + 0.5) / N) / size, (py + (sy + 0.5) / N) / size);
        r += cr * ca; g += cg * ca; b += cb * ca; a += ca;
      }
      const o = (py * size + px) * 4, t = N * N;
      buf[o] = a ? Math.round(r / a) : 0; buf[o + 1] = a ? Math.round(g / a) : 0; buf[o + 2] = a ? Math.round(b / a) : 0; buf[o + 3] = Math.round((a / t) * 255);
    }
  }
  return buf;
}
const cover = (d) => Math.min(1, Math.max(0, 0.5 - d * 1024)); // ~1px AA edge at 1024

// Mark: rounded medical cross + a supply-node dot. `s` scales the mark about the centre.
function mark(u, v, s, ink) {
  const x = 0.5 + (u - 0.5) / s, y = 0.5 + (v - 0.5) / s;
  const arm = 0.085;
  const d = Math.min(sdRound(x, y, 0.5, 0.5, 0.27, arm, arm), sdRound(x, y, 0.5, 0.5, arm, 0.27, arm));
  const dot = sdCircle(x, y, 0.745, 0.255, 0.065);
  const dot2 = sdCircle(x, y, 0.745, 0.255, 0.105);
  return { cross: cover(d * s), dot: cover(dot * s), halo: cover(dot2 * s), ink };
}

const background = (u, v) => {
  const t = Math.min(1, Math.max(0, (u + v) / 2));
  const base = mix(TEAL, NAVY, t * t * 1.1);
  const glow = Math.max(0, 1 - Math.hypot(u - 0.25, v - 0.2) / 0.7);
  return mix(base, [45, 212, 191], glow * 0.28);
};

const tile = (withTransparentCorners, scale, bg = true) => (u, v) => {
  const m = mark(u, v, scale, WHITE);
  const inside = withTransparentCorners ? cover(sdRound(u, v, 0.5, 0.5, 0.5, 0.5, 0.225)) : 1;
  let col = bg ? background(u, v) : [0, 0, 0];
  let alpha = bg ? inside : 0;
  // halo (bg-coloured ring) separates the node from the cross, then cross, then node on top
  const over = (c, a) => { col = mix(col, c, a); alpha = alpha + a * (1 - alpha); };
  if (!bg) { col = WHITE; }
  if (bg) over(background(u, v), m.halo * 0.9);
  over(WHITE, m.cross);
  over(bg ? CYAN : WHITE, m.dot);
  return [...col, bg ? Math.max(alpha, inside * (alpha > 0 ? 1 : 0)) : alpha];
};

const files = {
  "icon.png": [1024, tile(false, 1)], // iOS: opaque square, the OS masks the corners
  "splash-icon.png": [1024, tile(true, 1)],
  "favicon.png": [64, tile(true, 1)],
  "adaptive-icon.png": [1024, (u, v) => { // Android foreground: mark only, inside the 66% safe zone
    const m = mark(u, v, 0.62, WHITE);
    const a = Math.max(m.cross, m.dot);
    return [...(m.dot > m.cross ? CYAN : WHITE), a];
  }],
  "adaptive-icon-background.png": [1024, (u, v) => [...background(u, v), 1]],
  "adaptive-icon-monochrome.png": [1024, (u, v) => { const m = mark(u, v, 0.62, WHITE); return [255, 255, 255, Math.max(m.cross, m.dot)]; }],
  "notification-icon.png": [96, (u, v) => { const m = mark(u, v, 0.9, WHITE); return [255, 255, 255, Math.max(m.cross, m.dot)]; }],
};
for (const [name, [size, shade]] of Object.entries(files)) {
  writeFileSync(resolve(out, name), png(size, render(size, shade)));
  console.log(`assets/${name} (${size}px)`);
}

// Store listing icons (placeholders): Play wants 512x512, App Store Connect 1024x1024 opaque, both unrounded.
const storeOut = resolve(out, "../../../store/assets");
mkdirSync(storeOut, { recursive: true });
writeFileSync(resolve(storeOut, "play-icon-512.png"), png(512, render(512, tile(false, 1))));
writeFileSync(resolve(storeOut, "app-store-icon-1024.png"), pngRGB(1024, render(1024, tile(false, 1))));
console.log("store/assets/play-icon-512.png, app-store-icon-1024.png");
