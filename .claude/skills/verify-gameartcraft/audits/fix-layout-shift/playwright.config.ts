import { resolve } from "node:path";
import process from "node:process";

import { defineConfig } from "@playwright/test";

// Layout-shift audit (fix-layout-shift skill). Not part of the journey suite.
// UX_OUT: absolute evidence folder; UX_LABEL: before | after.
process.env.GAC_BACKGROUND_TEST = "1";
process.env.GAC_VERIFY_RUN ??= "layout-shift";
if (process.env.UX_OUT === undefined) {
  throw new Error("UX_OUT must be set to an absolute folder");
}

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.audit.ts",
  outputDir: resolve(process.env.UX_OUT, process.env.UX_LABEL ?? "run", "pw"),
  reporter: [["list"]],
  workers: 1,
  timeout: 300_000,
  use: { actionTimeout: 10_000 },
});
