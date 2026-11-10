import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { endpoints } from "../src/docs/catalog.js";
import { openApiDocument } from "../src/docs/openapi.js";
import { buildPostman } from "../src/docs/postman.js";

const docs = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs");
mkdirSync(docs, { recursive: true });
writeFileSync(resolve(docs, "openapi.json"), JSON.stringify(openApiDocument, null, 2) + "\n");
writeFileSync(resolve(docs, "meditrap-v2.postman_collection.json"), JSON.stringify(buildPostman(), null, 2) + "\n");

// Human-readable endpoint reference (generated: do not edit by hand).
const who = (a: (typeof endpoints)[number]["access"]) => (a === "public" ? "public" : a === "any" ? "any signed-in" : a.join(", "));
const tags = [...new Set(endpoints.map((e) => e.tag))];
const md = [
  "# API reference",
  "",
  "> Generated from `apps/api/src/docs/catalog.ts` by `npm run docs:generate`. Do not edit by hand.",
  "> Interactive docs: `/api/docs` (Swagger UI) · machine-readable: `/api/openapi.json` · Postman: `docs/meditrap-v2.postman_collection.json`.",
  "> **Gate** = also requires an active trial or paid subscription (`403` with a `code` otherwise). Errors: `{ success:false, message, code?, errors? }`. Lists: `{ success, data, page, limit, total, pages }`.",
  "",
  `${endpoints.length} operations.`,
  "",
  ...tags.flatMap((tag) => [
    `## ${tag}`,
    "",
    "| Method | Path | Who | Gate | What |",
    "|---|---|---|---|---|",
    ...endpoints.filter((e) => e.tag === tag).map((e) => `| \`${e.method.toUpperCase()}\` | \`/api${e.path}\` | ${who(e.access)} | ${e.gated ? "yes" : "no"} | ${e.summary} |`),
    "",
  ]),
].join("\n");
writeFileSync(resolve(docs, "API.md"), md);
console.log(`Wrote ${docs}/openapi.json, meditrap-v2.postman_collection.json, API.md`);
