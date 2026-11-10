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


// ---- deterministic PRNG so regenerated files don't churn in git
let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const PALETTE = [TEAL, CYAN, NAVY, GREEN, [0.98, 0.75, 0.14, 1], [0.94, 0.27, 0.27, 1], [1, 1, 1, 1]];

// ---- confetti: 44 pieces burst up and outward, spin, then fall and fade (play once)
const CONF_OP = 90;
const confetti = comp("confetti", CONF_OP, Array.from({ length: 44 }, (_, i) => {
  const ang = (i / 44) * Math.PI * 2 + rnd() * 0.5, power = 50 + rnd() * 70;
  const tx = 100 + Math.cos(ang) * power, ty = 100 + Math.sin(ang) * power * 0.8 - 20;
  const w = 7 + rnd() * 7, h = 4 + rnd() * 5, c = PALETTE[i % PALETTE.length];
  return layer(i + 1, `p${i}`, [group([rrect(w, h, 1.5), fill(c)])], {
    p: anim([[0, [100, 100, 0]], [28, [tx, ty, 0]], [CONF_OP, [tx + (rnd() - 0.5) * 30, ty + 70 + rnd() * 40, 0]]], true),
    r: anim([[0, [0]], [CONF_OP, [(rnd() > 0.5 ? 1 : -1) * (360 + rnd() * 540)]]]),
    o: anim([[0, [100]], [55, [100]], [CONF_OP, [0]]]),
    s: anim([[0, [0, 0, 100]], [6, [100, 100, 100]], [CONF_OP, [100, 100, 100]]], true),
  }, CONF_OP);
}));

// ---- spinner: a medical cross that turns inside a sweeping arc
const SPIN_OP = 60;
const spinner = comp("spinner", SPIN_OP, [
  layer(1, "cross", [group([rrect(46, 14, 7), fill(TEAL)]), group([rrect(14, 46, 7), fill(TEAL)])], { r: anim([[0, [0]], [SPIN_OP, [360]]]), s: anim([[0, [100, 100, 100]], [30, [88, 88, 100]], [SPIN_OP, [100, 100, 100]]], true) }, SPIN_OP),
  layer(2, "arc", [group([ellipse(96), { ty: "tm", s: still(0), e: still(28), o: anim([[0, [0]], [SPIN_OP, [360]]]), m: 1 }, stroke(CYAN, 5)])], {}, SPIN_OP),
]);

// ---- payment processing: a card gliding while rings pulse out
const PAY_OP = 90;
const processing = comp("processing", PAY_OP, [
  layer(1, "card", [group([rrect(84, 54, 10), fill(NAVY)]), group([rrect(84, 12, 0, [0, -10]), fill([0.05, 0.58, 0.53, 1])]), group([rrect(26, 8, 4, [-22, 14]), fill([1, 1, 1, 0.9])])], { p: anim([[0, [100, 104, 0]], [45, [100, 94, 0]], [PAY_OP, [100, 104, 0]]], true), r: anim([[0, [-4]], [45, [4]], [PAY_OP, [-4]]]) }, PAY_OP),
  layer(2, "ring1", [group([ellipse(120), stroke(TEAL, 3)])], { o: anim([[0, [60]], [PAY_OP, [0]]]), s: anim([[0, [60, 60, 100]], [PAY_OP, [130, 130, 100]]], true) }, PAY_OP),
  layer(3, "ring2", [group([ellipse(120), stroke(CYAN, 3)])], { o: anim([[30, [60]], [PAY_OP, [0]]]), s: anim([[30, [60, 60, 100]], [PAY_OP, [130, 130, 100]]], true) }, PAY_OP),
]);

// ---- welcome background: soft translucent discs drifting slowly (loops)
const BG_OP = 240;
const welcomeBg = comp("welcome-bg", BG_OP, Array.from({ length: 9 }, (_, i) => {
  const d = 24 + rnd() * 52, x = 20 + rnd() * 160, y = 20 + rnd() * 160, dx = (rnd() - 0.5) * 50, dy = (rnd() - 0.5) * 50;
  return layer(i + 1, `d${i}`, [group([ellipse(d), fill(PALETTE[i % 4], 18 + rnd() * 18)])], {
    p: anim([[0, [x, y, 0]], [BG_OP / 2, [x + dx, y + dy, 0]], [BG_OP, [x, y, 0]]], true),
  }, BG_OP);
}));

for (const [name, json] of Object.entries({ empty, success, loading, confetti, spinner, processing, "welcome-bg": welcomeBg })) {
  writeFileSync(resolve(out, `${name}.json`), JSON.stringify(json));
  console.log(`assets/lottie/${name}.json`);
}
