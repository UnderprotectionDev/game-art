import { defineConfig } from "@playwright/test";

const port = Number(process.env.GAC_WEB_TEST_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1024 || port > 65_535) {
  throw new Error("GAC_WEB_TEST_PORT must be a port between 1024 and 65535.");
}
const url = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.e2e.test.ts",
  use: { baseURL: url },
  webServer: {
    command: `vite preview --config vite.preview.config.ts --host 127.0.0.1 --port ${port} --strictPort`,
    url,
    reuseExistingServer: false,
  },
});
