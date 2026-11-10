import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openApiDocument } from "../src/docs/openapi.js";
import { buildPostman } from "../src/docs/postman.js";

const docs = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs");
mkdirSync(docs, { recursive: true });
writeFileSync(resolve(docs, "openapi.json"), JSON.stringify(openApiDocument, null, 2) + "\n");
writeFileSync(resolve(docs, "meditrap-v2.postman_collection.json"), JSON.stringify(buildPostman(), null, 2) + "\n");
console.log(`Wrote ${docs}/openapi.json and meditrap-v2.postman_collection.json`);
