import { resolve } from "node:path";
import process from "node:process";

import { defineConfig } from "@playwright/test";

// Interrupt audit: never shows windows, writes to its own evidence folder.
process.env.GAC_BACKGROUND_TEST = "1";

const repo = resolve(import.meta.dirname, "../../../../..");

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.audit.ts",
  outputDir:
    process.env.UX_OUT ?? resolve(repo, "test-results/ux-r3/interrupt-ui"),
  reporter: [["list"]],
  workers: 1,
  timeout: 600_000,
});
