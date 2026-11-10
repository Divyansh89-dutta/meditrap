// Verifies every "- **Field (≤N):** `text`" line in store/aso/*.md fits its store limit. Run: npm run store:check
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "aso");
let bad = 0, checked = 0;
for (const f of readdirSync(dir).filter((n) => n.endsWith(".md"))) {
  readFileSync(join(dir, f), "utf8").split("\n").forEach((line, i) => {
    const m = /^- \*\*(.+?) \(≤(\d+)\):\*\* `(.+)`$/.exec(line);
    if (!m) return;
    checked++;
    const len = [...m[3]].length; // code points, which is how the stores count
    if (len > Number(m[2])) { bad++; console.error(`✗ ${f}:${i + 1} ${m[1]} is ${len}/${m[2]}`); }
    else console.log(`✓ ${f}:${i + 1} ${m[1]} ${len}/${m[2]}`);
  });
}
console.log(`\n${checked} fields checked, ${bad} over the limit.`);
process.exit(bad ? 1 : 0);
