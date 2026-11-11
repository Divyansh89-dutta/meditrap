/** @type {import('jest').Config} */
export default {
  preset: "ts-jest/presets/default-esm",
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.test.ts"],
  extensionsToTreatAsEsm: [".ts"],
  moduleNameMapper: { "^(\\.{1,2}/.*)\\.js$": "$1" },
  transform: { "^.+\\.ts$": ["ts-jest", { useESM: true, tsconfig: "tsconfig.test.json", diagnostics: { ignoreCodes: [151002] } }] },
  setupFiles: ["<rootDir>/tests/setupEnv.ts"],
  testTimeout: 60_000,
  // Only used with --coverage (CI). Measured at introduction: ~90% statements, ~74% branches, ~92% functions, ~94% lines.
  // Thresholds are a floor, not a target: raise them when coverage rises.
  collectCoverageFrom: ["src/**/*.ts", "!src/server.ts"], // server.ts is process wiring (signals, listen), covered by the boot check instead
  coverageReporters: ["text-summary", "lcov"],
  coverageThreshold: { global: { branches: 60, functions: 70, lines: 70, statements: 70 } },
};
