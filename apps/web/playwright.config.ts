import { defineConfig } from "@playwright/test";

const port = Number(process.env.GAC_WEB_TEST_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1024 || port > 65_534) {
  throw new Error("GAC_WEB_TEST_PORT must be a port between 1024 and 65534.");
}
const labPort = port + 1;
const siteUrl = `http://127.0.0.1:${port}`;
const labUrl = `http://127.0.0.1:${labPort}`;
const labTests = "**/lab.e2e.test.ts";
const preview =
  "vite preview --config vite.preview.config.ts --host 127.0.0.1 --strictPort";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.e2e.test.ts",
  projects: [
    { name: "site", testIgnore: labTests, use: { baseURL: siteUrl } },
    { name: "lab", testMatch: labTests, use: { baseURL: labUrl } },
  ],
  webServer: [
    {
      command: `${preview} --port ${port}`,
      url: siteUrl,
      reuseExistingServer: false,
    },
    {
      // The published build has no Lab, so its tests build their own. Vite
      // refuses a second preview of one project unless told it is meant.
      command: `vite build --mode development && ${preview} --bypass-lock --outDir dist/lab/client --port ${labPort}`,
      // During prerender Vite listens on the first localhost address. On
      // Windows a slow loopback connection can race a refused IPv4 fallback.
      env:
        process.platform === "win32"
          ? {
              NODE_OPTIONS:
                `${process.env.NODE_OPTIONS ?? ""} --no-network-family-autoselection`.trim(),
            }
          : {},
      url: labUrl,
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
});
