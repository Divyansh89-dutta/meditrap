// Authors the small brand Lottie animations as plain JSON (no After Effects needed).
// Run: node scripts/generate-lottie.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const out = resolve(dirname(fileURLToPath(import.meta.url)), "../assets/lottie");
mkdirSync(out, { recursive: true });

const TEAL = [0.051, 0.58, 0.533, 1], CYAN = [0.024, 0.714, 0.831, 1], NAVY = [0.118, 0.227, 0.373, 1], GREEN = [0.063, 0.725, 0.506, 1];
const EASE = { i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } };
const EASE3 = { i: { x: [0.4, 0.4, 0.4], y: [1, 1, 1] }, o: { x: [0.6, 0.6, 0.6], y: [0, 0, 0] } };
const still = (k) => ({ a: 0, k });
/** keyframes: [[t, value], ...] (value is array) */
const anim = (frames, three = false) => ({ a: 1, k: frames.map(([t, s], i) => (i === frames.length - 1 ? { t, s } : { t, s, ...(three ? EASE3 : EASE) })) });
const tr = (o = {}) => ({ ty: "tr", p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100), sk: still(0), sa: still(0), ...o });
const fill = (c, o = 100) => ({ ty: "fl", c: still(c), o: still(o), r: 1 });
const stroke = (c, w, o = 100) => ({ ty: "st", c: still(c), o: still(o), w: still(w), lc: 2, lj: 2 });
const group = (items, nm = "g") => ({ ty: "gr", it: [...items, tr()], nm });
const ellipse = (d, p = [0, 0]) => ({ ty: "el", p: still(p), s: still([d, d]) });
const rrect = (w, h, r, p = [0, 0]) => ({ ty: "rc", p: still(p), s: still([w, h]), r: still(r) });
const layer = (ind, nm, shapes, ks, op) => ({
  ddd: 0, ind, ty: 4, nm, sr: 1, ip: 0, op, st: 0, bm: 0, ao: 0, shapes,
  ks: { o: still(100), r: still(0), p: still([100, 100, 0]), a: still([0, 0, 0]), s: still([100, 100, 100]), ...ks },
});
const comp = (nm, op, layers, fr = 30) => ({ v: "5.7.4", fr, ip: 0, op, w: 200, h: 200, nm, ddd: 0, assets: [], layers });

// ---- empty: a pulsing medical cross with an orbiting supply dot and an expanding ring
const EMPTY_OP = 90;
const empty = comp("empty", EMPTY_OP, [
  layer(1, "dot", [group([ellipse(14, [58, 0]), fill(CYAN)])], { r: anim([[0, [0]], [EMPTY_OP, [360]]]) }, EMPTY_OP),
  layer(2, "cross", [group([rrect(70, 22, 11), fill(TEAL)]), group([rrect(22, 70, 11), fill(TEAL)])], { s: anim([[0, [100, 100, 100]], [45, [108, 108, 100]], [EMPTY_OP, [100, 100, 100]]], true) }, EMPTY_OP),
  layer(3, "ring", [group([ellipse(120), stroke(TEAL, 3)])], { o: anim([[0, [55]], [EMPTY_OP, [0]]]), s: anim([[0, [70, 70, 100]], [EMPTY_OP, [150, 150, 100]]], true) }, EMPTY_OP),
]);

// ---- success: circle draws, check draws, whole thing pops
const SUCCESS_OP = 60;
const trim = (frames) => ({ ty: "tm", s: still(0), e: anim(frames), o: still(0), m: 1 });
const success = comp("success", SUCCESS_OP, [
  layer(1, "check", [group([{ ty: "sh", ks: still({ i: [[0, 0], [0, 0], [0, 0]], o: [[0, 0], [0, 0], [0, 0]], v: [[-26, 2], [-8, 20], [28, -18]], c: false }) }, trim([[18, [0]], [38, [100]]]), stroke([1, 1, 1, 1], 11)])], {}, SUCCESS_OP),
  layer(2, "disc", [group([ellipse(116), fill(GREEN)])], { s: anim([[0, [0, 0, 100]], [14, [112, 112, 100]], [24, [100, 100, 100]]], true) }, SUCCESS_OP),
  layer(3, "ring", [group([ellipse(150), stroke(GREEN, 4)])], { o: anim([[10, [70]], [SUCCESS_OP, [0]]]), s: anim([[10, [70, 70, 100]], [SUCCESS_OP, [130, 130, 100]]], true) }, SUCCESS_OP),
]);

// ---- loading: three dots bouncing in sequence (cross-coloured)
const LOAD_OP = 45;
const dotLayer = (ind, x, delay, c) =>
  layer(ind, `dot${ind}`, [group([ellipse(22), fill(c)])], {
    p: anim([[delay, [x, 100, 0]], [delay + 11, [x, 78, 0]], [delay + 22, [x, 100, 0]], [LOAD_OP + delay, [x, 100, 0]]], true),
  }, LOAD_OP + 30);
const loading = comp("loading", LOAD_OP, [dotLayer(1, 60, 0, TEAL), dotLayer(2, 100, 6, CYAN), dotLayer(3, 140, 12, NAVY)]);

for (const [name, json] of Object.entries({ empty, success, loading })) {
  writeFileSync(resolve(out, `${name}.json`), JSON.stringify(json));
  console.log(`assets/lottie/${name}.json`);
}
