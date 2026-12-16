import { resolve } from "node:path";
import process from "node:process";

import { defineConfig } from "@playwright/test";

// Workers inherit these, so every process in one run agrees on them.
process.env.GAC_BACKGROUND_TEST =
  process.env.GAC_SHOW_TEST_WINDOWS === "1" ? "0" : "1";
process.env.GAC_VERIFY_RUN ??= new Date()
  .toISOString()
  .replaceAll(/[:.]/gu, "-");

const repo = resolve(import.meta.dirname, "../../..");

export default defineConfig({
  testDir: "./journeys",
  testMatch: "**/*.verify.ts",
  // Each run writes to its own folder, so a new run never erases older proof.
  outputDir: resolve(
    repo,
    "test-results/verify-gameartcraft",
    process.env.GAC_VERIFY_RUN
  ),
  reporter: [["list"]],
  workers: 1,
  timeout: 120_000,
});
