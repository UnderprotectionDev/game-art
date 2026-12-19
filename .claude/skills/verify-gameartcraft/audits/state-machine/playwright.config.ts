import { resolve } from "node:path";
import process from "node:process";

import { defineConfig } from "@playwright/test";

// State-machine audit: captures every workbench state. Not part of the
// journey suite. UX_OUT: absolute evidence folder (before or after).
process.env.GAC_BACKGROUND_TEST = "1";
process.env.GAC_UX_AUDIT = "1";
process.env.GAC_VERIFY_RUN ??= "state-machine";
if (process.env.UX_OUT === undefined) {
  throw new Error("UX_OUT must be set to an absolute folder");
}

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.audit.ts",
  outputDir: resolve(process.env.UX_OUT, "pw"),
  reporter: [["list"]],
  workers: 1,
  timeout: 900_000,
  use: { actionTimeout: 15_000 },
});
