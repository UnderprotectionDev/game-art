import process from "node:process";

import { defineConfig } from "@playwright/test";

// Test workers and the Electron processes they launch inherit this flag.
process.env.GAC_BACKGROUND_TEST =
  process.env.GAC_SHOW_TEST_WINDOWS === "1" ? "0" : "1";

export default defineConfig({
  testDir: "./apps/desktop/tests",
  testMatch: "**/*.e2e.test.ts",
  workers: 1,
  timeout: 30_000,
});
