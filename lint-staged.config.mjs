// Function form on purpose: `tsc -p` rejects file arguments, and type errors can sit in files that were NOT staged,
// so each workspace is type-checked as a whole whenever one of its files is staged.
export default {
  "apps/api/**/*.ts": () => "npm run typecheck -w apps/api",
  "apps/mobile/**/*.{ts,tsx}": () => "npm run typecheck -w apps/mobile",
  // eslint's config lives in apps/mobile, so run it from there on just the staged files.
  "apps/mobile/**/*.{ts,tsx,js,jsx}": (files) => [`npm exec -w apps/mobile -- eslint --fix ${files.map((f) => JSON.stringify(f)).join(" ")}`],
};
