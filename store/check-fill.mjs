// Counts unreplaced [[FILL ...]] markers across the store pack. Exit 1 while any remain. Run: npm run store:check-fill
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(md|html)$/.test(n) && n !== "README.md" && n !== "release-checklist.md") files.push(p);
  }
})(root);

let total = 0;
for (const f of files) {
  const n = (readFileSync(f, "utf8").match(/\[\[FILL/g) ?? []).length;
  if (n) console.log(`${String(n).padStart(3)}  ${f.slice(root.length + 1)}`);
  total += n;
}
console.log(`\n${total} unfilled marker(s).`);
process.exit(total ? 1 : 0);
