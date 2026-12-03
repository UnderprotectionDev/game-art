import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./apps/desktop/tests",
  testMatch: "**/*.e2e.test.ts",
  workers: 1,
  timeout: 30_000,
});
