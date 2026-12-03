import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.e2e.test.ts",
  use: { baseURL: "http://127.0.0.1:4173" },
  webServer: {
    command:
      "vite preview --config vite.preview.config.ts --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
  },
});
